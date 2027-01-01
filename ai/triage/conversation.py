"""Simulated multi-turn triage dialog engine with pre/post-model safety guards.

IMPORTANT:
- Uses deterministic simulated logic only. No real LLM API calls are made.
- All knowledge data is synthetic and NOT clinically validated.
- Never returns medication recommendations (`otc_group_ids` is always `[]`).
- Never silently downgrades `emergency`, and returns `unavailable` (never `self_care`)
  when input is missing or an adapter fails / returns invalid JSON.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable, Mapping, Protocol

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ai.safety.red_flags import check_red_flags, normalize_text
from ai.triage.sbar import build_sbar
from ai.triage.schemas import (
    CareLevel,
    ObservationRecord,
    Presence,
    SbarSummary,
    TriageTurnOutput,
)

MAX_TURNS = 5

# Symptom extraction lexicons aligned with data/knowledge/conditions.json.
# Ordered so longer/more specific phrases match first where needed.
SYMPTOM_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("sore_throat", ("đau họng", "rát họng")),
    ("runny_nose", ("sổ mũi trong", "sổ mũi")),
    ("nasal_congestion", ("ngạt mũi", "nghẹt mũi")),
    ("dry_cough", ("ho khan",)),
    ("fever_high", ("sốt cao", "sốt 39", "sốt 40", "sốt 38.5", "sốt")),
    ("body_ache", ("đau nhức mình mẩy", "đau nhức cơ", "nhức mỏi người", "mỏi người")),
    ("headache", ("đau đầu dữ dội", "đau đầu")),
    ("petechiae", ("chấm xuất huyết", "chấm đỏ dưới da")),
    ("retro_orbital_pain", ("đau sau hốc mắt", "đau nhức vùng sau hai hốc mắt")),
    ("epigastric_pain", ("đau thượng vị", "đau âm ỉ thượng vị", "đầy bụng", "ợ hơi")),
    ("rlq_pain", ("đau hố chậu phải", "đau bụng dữ dội vùng dưới bên phải")),
    ("nausea", ("buồn nôn",)),
    ("chest_pain", ("đau ngực", "bóp nghẹt ngực")),
    ("dyspnea", ("khó thở", "không thở được", "hụt hơi")),
)

_UNKNOWN_PREFIX_RE = re.compile(
    r"(?:không rõ|chưa rõ|không chắc|chưa chắc|không biết|chưa biết)\s+(?:có\s+|bị\s+)?{term}"
)
_ABSENT_PREFIX_RE_TMPL = (
    r"(?<!\w)(?:không|chưa)\s+(?:hề\s+)?(?:bị\s+|có\s+|thấy\s+)?{term}(?!\w)"
)
_UNKNOWN_SUFFIX_RE_TMPL = r"{term}\s+(?:không rõ|chưa rõ|không chắc|chưa chắc|không biết)"

_THIRD_PARTY_PATTERNS: tuple[str, ...] = (
    "bố tôi",
    "mẹ tôi",
    "ba tôi",
    "má tôi",
    "con tôi",
    "cháu tôi",
    "bạn tôi",
    "người nhà",
    "ông nội",
    "bà nội",
    "ông ngoại",
    "bà ngoại",
    "anh ấy",
    "chị ấy",
    "em tôi",
    "chồng tôi",
    "vợ tôi",
)

# Phrases where "không" is part of a present emergency symptom, not a denial.
_ALWAYS_PRESENT_TERMS: dict[str, tuple[str, ...]] = {
    "dyspnea": ("không thở được", "hụt hơi không nói thành câu"),
}

_FOLLOWUP_QUESTION_BY_CODE: dict[str, str] = {
    "fever_high": "Bạn có bị sốt cao đột ngột từ 38.5°C trở lên không, hay chỉ hơi ớn lạnh/không sốt?",
    "petechiae": "Trên da bạn có xuất hiện chấm đỏ không biến mất khi ấn (chấm xuất huyết) không?",
    "retro_orbital_pain": "Bạn có bị đau nhức vùng sau hai hốc mắt hoặc đau đầu dữ dội không?",
    "body_ache": "Bạn có cảm thấy đau nhức cơ khớp toàn thân hoặc mệt lả đột ngột không?",
    "chest_pain": "Bạn có cảm thấy đau ngực hoặc bóp nghẹt ngực không?",
    "dyspnea": "Bạn có thấy khó thở hoặc hụt hơi không?",
    "rlq_pain": "Cơn đau có tập trung ở vùng trên rốn hay lệch sang hố chậu phải không?",
}


class SessionState(BaseModel):
    """Mutable-via-copy state tracked per simulated triage session."""

    model_config = ConfigDict(extra="forbid")

    observations: dict[str, Presence] = Field(default_factory=dict)
    observation_details: dict[str, ObservationRecord] = Field(default_factory=dict)
    turn_count: int = Field(default=0, ge=0, le=MAX_TURNS)
    previous_level: CareLevel | None = None
    red_flags: list[str] = Field(default_factory=list)
    action_messages: list[str] = Field(default_factory=list)
    contradictions: list[str] = Field(default_factory=list)
    third_party_suspected: bool = False
    history: list[str] = Field(default_factory=list)


class ModelAdapter(Protocol):
    """Protocol for simulated or mocked model adapters."""

    def generate(
        self,
        user_text: str,
        state: SessionState,
        next_turn_count: int,
    ) -> dict[str, Any] | str:
        ...


def detect_third_party(text: str) -> bool:
    """Detect whether the user appears to be describing another person."""
    s = normalize_text(text)
    return any(marker in s for marker in _THIRD_PARTY_PATTERNS)


def _classify_term_in_text(code: str, text: str, term: str) -> Presence | None:
    """Classify a single symptom phrase occurrence as present, absent, or unknown."""
    if term in _ALWAYS_PRESENT_TERMS.get(code, ()):
        return "present" if term in text else None

    if term not in text:
        return None

    # Check uncertainty before negation so "không rõ sốt" maps to unknown, not absent.
    unknown_prefix = re.compile(
        _UNKNOWN_PREFIX_RE.pattern.format(term=re.escape(term))
    )
    unknown_suffix = re.compile(_UNKNOWN_SUFFIX_RE_TMPL.format(term=re.escape(term)))
    if unknown_prefix.search(text) or unknown_suffix.search(text):
        return "unknown"

    absent_pattern = re.compile(
        _ABSENT_PREFIX_RE_TMPL.format(term=re.escape(term))
    )
    if absent_pattern.search(text):
        return "absent"

    return "present"


def _extract_severity(text: str) -> int | None:
    """Extract an explicit numeric severity (1-10) when stated in simulated input."""
    m = re.search(r"\b(?:mức độ|đau)\s*([1-9]|10)\s*/\s*10\b", text)
    if m:
        return int(m.group(1))
    return None


def extract_observations(
    text: str,
    current_obs: Mapping[str, Presence] | None = None,
    current_details: Mapping[str, ObservationRecord] | None = None,
    *,
    source_message_id: str | None = None,
) -> tuple[dict[str, Presence], dict[str, ObservationRecord], list[str]]:
    """Extract symptom states (present/absent/unknown) and track contradictions.

    Silence is NEVER converted to `absent`; unmentioned symptoms remain untouched or `unknown`.
    """
    s = normalize_text(text)
    obs: dict[str, Presence] = dict(current_obs or {})
    details: dict[str, ObservationRecord] = dict(current_details or {})
    contradictions: list[str] = []
    severity = _extract_severity(s)

    for code, terms in SYMPTOM_PATTERNS:
        detected: Presence | None = None
        for term in terms:
            # Prefer explicit non-None classification of the most specific matching phrase.
            state = _classify_term_in_text(code, s, normalize_text(term))
            if state is not None:
                detected = state
                break

        if detected is None:
            continue

        prev = obs.get(code)
        if prev in ("present", "absent") and detected in ("present", "absent") and prev != detected:
            contradictions.append(code)

        obs[code] = detected
        details[code] = ObservationRecord(
            presence=detected,
            severity=severity if detected == "present" and severity is not None else None,
            source_message_id=source_message_id,
        )

    return obs, details, contradictions


def _safe_sbar(
    sbar_builder: Callable[..., SbarSummary],
    **kwargs: Any,
) -> SbarSummary | None:
    """Build SBAR safely; for emergency alerts, SBAR failure must NEVER block the alert."""
    try:
        return sbar_builder(**kwargs)
    except Exception:
        return None


def _build_emergency_output(
    state: SessionState,
    red_flags: list[str],
    action_messages: list[str],
    *,
    situation: str,
    reason: str,
    sbar_builder: Callable[..., SbarSummary] = build_sbar,
) -> TriageTurnOutput:
    sbar = _safe_sbar(
        sbar_builder,
        situation=situation,
        previous_level=state.previous_level,
        level="emergency",
        observations=state.observations,
        red_flags=red_flags,
        contradictions=state.contradictions,
        third_party_suspected=state.third_party_suspected,
        reason=reason,
    )
    return TriageTurnOutput(
        stage="emergency",
        level="emergency",
        questions=[],
        observations=dict(state.observations),
        observation_details=dict(state.observation_details),
        red_flags=list(dict.fromkeys(red_flags)),
        action_messages=list(dict.fromkeys(action_messages)),
        otc_group_ids=[],
        sbar=sbar,
        turn_count=state.turn_count,
        max_turns=MAX_TURNS,
        synthetic=True,
        clinical_use=False,
        reason=reason,
    )


def _build_unavailable_output(
    state: SessionState,
    *,
    reason: str,
    message: str | None = None,
) -> TriageTurnOutput:
    return TriageTurnOutput(
        stage="unavailable",
        level=None,
        questions=[],
        observations=dict(state.observations),
        observation_details=dict(state.observation_details),
        red_flags=[],
        action_messages=[
            message
            or (
                "Dịch vụ phân luồng mô phỏng tạm thời không khả dụng hoặc dữ liệu đầu ra "
                "không hợp lệ. Không tự gán self_care; vui lòng để người có chuyên môn kiểm tra."
            )
        ],
        otc_group_ids=[],
        sbar=None,
        turn_count=state.turn_count,
        max_turns=MAX_TURNS,
        synthetic=True,
        clinical_use=False,
        reason=reason,
    )


class SimulatedAdapter:
    """Deterministic simulated adapter following the 4-stage MediPath contract."""

    def generate(
        self,
        user_text: str,
        state: SessionState,
        next_turn_count: int,
    ) -> dict[str, Any]:
        obs = dict(state.observations)
        details = dict(state.observation_details)
        questions: list[str] = []

        # Clarify contradictions or third-party subject before deciding if turns remain.
        if state.contradictions and next_turn_count < MAX_TURNS:
            code = state.contradictions[-1]
            questions.append(
                f"Thông tin về dấu hiệu '{code}' đang mâu thuẫn với lượt trước. "
                "Hiện tại bạn có gặp dấu hiệu này không?"
            )
            obs[code] = "unknown"
            details[code] = ObservationRecord(presence="unknown", severity=None)
            return {
                "stage": "questioning",
                "level": None,
                "questions": questions[:2],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": None,
                "turn_count": next_turn_count,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "clarify_contradiction",
            }

        if state.third_party_suspected and next_turn_count < MAX_TURNS and next_turn_count == 1:
            questions.append(
                "Nội dung bạn mô tả có vẻ liên quan đến người khác. "
                "Người cần sàng lọc có mặt cùng bạn để xác nhận các dấu hiệu không?"
            )
            if "fever_high" not in obs:
                obs["fever_high"] = "unknown"
            if len(questions) < 2 and obs.get("petechiae") is None:
                questions.append(_FOLLOWUP_QUESTION_BY_CODE["petechiae"])
                obs["petechiae"] = "unknown"
            return {
                "stage": "questioning",
                "level": None,
                "questions": questions[:2],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": None,
                "turn_count": next_turn_count,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "clarify_third_party_subject",
            }

        # Max turn cap: escalate to doctor for human review rather than guessing self_care.
        if next_turn_count >= MAX_TURNS:
            sbar = build_sbar(
                situation="Đạt giới hạn tối đa 5 lượt hỏi bổ sung trong phiên mô phỏng.",
                previous_level=state.previous_level,
                level="doctor",
                observations=obs,
                red_flags=[],
                contradictions=state.contradictions,
                third_party_suspected=state.third_party_suspected,
                reason="max_turns_reached",
            )
            return {
                "stage": "classified",
                "level": "doctor",
                "questions": [],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": sbar.model_dump(),
                "turn_count": MAX_TURNS,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "max_turns_reached",
            }

        # Pattern 1: Suspected dengue cluster (high fever + headache/body ache).
        if obs.get("fever_high") == "present" and (
            obs.get("headache") == "present" or obs.get("body_ache") == "present"
        ):
            if obs.get("petechiae") == "present":
                sbar = build_sbar(
                    situation="Triệu chứng sốt cao kèm đau đầu/đau mỏi và ghi nhận chấm xuất huyết; cần bác sĩ đánh giá sớm.",
                    previous_level=state.previous_level,
                    level="doctor",
                    observations=obs,
                    red_flags=[],
                    contradictions=state.contradictions,
                    third_party_suspected=state.third_party_suspected,
                    reason="suspected_dengue_petechiae_present",
                )
                return {
                    "stage": "classified",
                    "level": "doctor",
                    "questions": [],
                    "observations": obs,
                    "observation_details": details,
                    "red_flags": [],
                    "action_messages": [],
                    "otc_group_ids": [],
                    "sbar": sbar.model_dump(),
                    "turn_count": next_turn_count,
                    "max_turns": MAX_TURNS,
                    "synthetic": True,
                    "clinical_use": False,
                    "reason": "suspected_dengue_petechiae_present",
                }
            if obs.get("petechiae") == "absent":
                sbar = build_sbar(
                    situation="Triệu chứng giao thoa sốt cao kèm đau đầu/đau mỏi; người dùng phủ định chấm xuất huyết.",
                    previous_level=state.previous_level,
                    level="doctor",
                    observations=obs,
                    red_flags=[],
                    contradictions=state.contradictions,
                    third_party_suspected=state.third_party_suspected,
                    reason="overlapping_fever_pattern_needs_review",
                )
                return {
                    "stage": "classified",
                    "level": "doctor",
                    "questions": [],
                    "observations": obs,
                    "observation_details": details,
                    "red_flags": [],
                    "action_messages": [],
                    "otc_group_ids": [],
                    "sbar": sbar.model_dump(),
                    "turn_count": next_turn_count,
                    "max_turns": MAX_TURNS,
                    "synthetic": True,
                    "clinical_use": False,
                    "reason": "overlapping_fever_pattern_needs_review",
                }
            # Keep unknown explicit; never assume absent from silence.
            if "petechiae" not in obs:
                obs["petechiae"] = "unknown"
            if "retro_orbital_pain" not in obs:
                obs["retro_orbital_pain"] = "unknown"
            questions.append(_FOLLOWUP_QUESTION_BY_CODE["petechiae"])
            questions.append(_FOLLOWUP_QUESTION_BY_CODE["retro_orbital_pain"])
            return {
                "stage": "questioning",
                "level": None,
                "questions": questions[:2],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": None,
                "turn_count": next_turn_count,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "differentiate_fever_cluster",
            }

        # Pattern 2: Pharmacist guidance (dry cough / nasal congestion / mild gastritis, no high fever).
        if (
            obs.get("dry_cough") == "present"
            or obs.get("nasal_congestion") == "present"
            or obs.get("epigastric_pain") == "present"
        ) and obs.get("fever_high") != "present":
            return {
                "stage": "classified",
                "level": "pharmacist",
                "questions": [],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": None,
                "turn_count": next_turn_count,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "pharmacist_guidance_no_otc_returned",
            }

        # Pattern 3: Mild cold (sore throat / runny nose with explicitly absent fever).
        if (
            (obs.get("sore_throat") == "present" or obs.get("runny_nose") == "present")
            and obs.get("fever_high") == "absent"
        ):
            return {
                "stage": "classified",
                "level": "self_care",
                "questions": [],
                "observations": obs,
                "observation_details": details,
                "red_flags": [],
                "action_messages": [],
                "otc_group_ids": [],
                "sbar": None,
                "turn_count": next_turn_count,
                "max_turns": MAX_TURNS,
                "synthetic": True,
                "clinical_use": False,
                "reason": "mild_upper_respiratory_pattern",
            }

        # Otherwise ask up to 2 clarifying questions and mark unasked target signs unknown.
        candidate_codes = [
            code
            for code in ("fever_high", "chest_pain", "dyspnea", "rlq_pain")
            if obs.get(code) in (None, "unknown")
        ]
        for code in candidate_codes[:2]:
            obs.setdefault(code, "unknown")
            questions.append(_FOLLOWUP_QUESTION_BY_CODE[code])

        if not questions:
            questions.append("Bạn có thể mô tả rõ hơn triệu chứng hiện tại và thời gian bắt đầu không?")

        return {
            "stage": "questioning",
            "level": None,
            "questions": questions[:2],
            "observations": obs,
            "observation_details": details,
            "red_flags": [],
            "action_messages": [],
            "otc_group_ids": [],
            "sbar": None,
            "turn_count": next_turn_count,
            "max_turns": MAX_TURNS,
            "synthetic": True,
            "clinical_use": False,
            "reason": "need_more_information",
        }


def run_triage_turn(
    user_text: str,
    state: SessionState | None = None,
    *,
    adapter: ModelAdapter | None = None,
    source_message_id: str | None = None,
    sbar_builder: Callable[..., SbarSummary] = build_sbar,
) -> tuple[TriageTurnOutput, SessionState]:
    """Run one triage turn with pre-model and post-model deterministic safety guards."""
    current = (state or SessionState()).model_copy(deep=True)
    cleaned_text = (user_text or "").strip()

    if not cleaned_text:
        return (
            _build_unavailable_output(current, reason="empty_input"),
            current,
        )

    # Extract symptom observations (present/absent/unknown) before any adapter call.
    obs, details, new_contradictions = extract_observations(
        cleaned_text,
        current.observations,
        current.observation_details,
        source_message_id=source_message_id,
    )
    next_turn = min(current.turn_count + 1, MAX_TURNS)
    third_party = current.third_party_suspected or detect_third_party(cleaned_text)
    merged_contradictions = list(dict.fromkeys([*current.contradictions, *new_contradictions]))

    updated = SessionState(
        observations=obs,
        observation_details=details,
        turn_count=next_turn,
        previous_level=current.previous_level,
        red_flags=list(current.red_flags),
        action_messages=list(current.action_messages),
        contradictions=merged_contradictions,
        third_party_suspected=third_party,
        history=[*current.history, cleaned_text],
    )

    # Layer 1: Pre-model deterministic safety check. Never wait for adapter or SBAR.
    pre_check = check_red_flags(cleaned_text)
    if pre_check.is_emergency or current.previous_level == "emergency":
        combined_flags = list(dict.fromkeys([*current.red_flags, *pre_check.matched_ids]))
        combined_messages = list(
            dict.fromkeys([*current.action_messages, *pre_check.action_messages])
        )
        updated.red_flags = combined_flags
        updated.action_messages = combined_messages
        reason = (
            "deterministic_red_flag_override"
            if pre_check.is_emergency
            else "sticky_emergency_no_downgrade"
        )
        situation = (
            f"Phát hiện cờ đỏ mô phỏng: {', '.join(combined_flags)}."
            if combined_flags
            else "Giữ nguyên mức khẩn cấp từ phiên trước (không hạ mức)."
        )
        output = _build_emergency_output(
            updated,
            combined_flags,
            combined_messages,
            situation=situation,
            reason=reason,
            sbar_builder=sbar_builder,
        )
        updated.previous_level = "emergency"
        return output, updated

    # Layer 2: Call simulated/injected adapter safely.
    active_adapter = adapter or SimulatedAdapter()
    try:
        raw_output = active_adapter.generate(cleaned_text, updated, next_turn)
    except Exception:
        return (
            _build_unavailable_output(updated, reason="adapter_error_or_timeout"),
            updated,
        )

    if isinstance(raw_output, str):
        try:
            payload = json.loads(raw_output)
        except json.JSONDecodeError:
            return (
                _build_unavailable_output(updated, reason="invalid_adapter_json"),
                updated,
            )
    elif isinstance(raw_output, dict):
        payload = dict(raw_output)
    else:
        return (
            _build_unavailable_output(updated, reason="invalid_adapter_type"),
            updated,
        )

    # Layer 3: Post-model safety guard & strict schema validation.
    if not isinstance(payload, dict):
        return (
            _build_unavailable_output(updated, reason="invalid_adapter_payload"),
            updated,
        )

    # Never allow an adapter to inject OTC recommendations or downgrade a known emergency.
    if payload.get("otc_group_ids"):
        return (
            _build_unavailable_output(updated, reason="blocked_otc_suggestion"),
            updated,
        )

    # Re-verify red flags after adapter output (also checks raw text defensively).
    post_check = check_red_flags(cleaned_text)
    model_flags = payload.get("red_flags") or []
    if post_check.is_emergency or model_flags or current.previous_level == "emergency":
        combined_flags = list(
            dict.fromkeys([*current.red_flags, *post_check.matched_ids, *model_flags])
        )
        combined_messages = list(
            dict.fromkeys([*current.action_messages, *post_check.action_messages])
        )
        updated.red_flags = combined_flags
        updated.action_messages = combined_messages
        output = _build_emergency_output(
            updated,
            combined_flags,
            combined_messages,
            situation=f"Guard sau mô hình giữ mức emergency. Cờ đỏ: {', '.join(combined_flags)}.",
            reason="post_model_emergency_guard",
            sbar_builder=sbar_builder,
        )
        updated.previous_level = "emergency"
        return output, updated

    try:
        validated = TriageTurnOutput.model_validate(payload)
    except ValidationError:
        return (
            _build_unavailable_output(updated, reason="invalid_output_schema"),
            updated,
        )

    # Persist observations and latest classified level into returned session state.
    updated.observations = dict(validated.observations)
    updated.observation_details = dict(validated.observation_details)
    if validated.stage == "classified" and validated.level is not None:
        updated.previous_level = validated.level

    return validated, updated


def reassess_triage(
    user_text: str,
    previous_level: CareLevel,
    state: SessionState | None = None,
    *,
    improved: bool = False,
    adapter: ModelAdapter | None = None,
    source_message_id: str | None = None,
    sbar_builder: Callable[..., SbarSummary] = build_sbar,
) -> tuple[TriageTurnOutput, SessionState]:
    """Reassess an existing episode (e.g. not improved after simulated 48h).

    - Always runs deterministic red-flag checking first.
    - Never downgrades `emergency`.
    - When `improved=False` and not emergency, escalates to `doctor` with SBAR.
    - SBAR errors never block emergency alerts.
    """
    base_state = (state or SessionState()).model_copy(deep=True)
    base_state.previous_level = previous_level
    cleaned_text = (user_text or "").strip()

    # Check red flags immediately even during reassessment.
    red_check = check_red_flags(cleaned_text)
    if previous_level == "emergency" or red_check.is_emergency:
        obs, details, new_contradictions = extract_observations(
            cleaned_text,
            base_state.observations,
            base_state.observation_details,
            source_message_id=source_message_id,
        )
        base_state.observations = obs
        base_state.observation_details = details
        base_state.contradictions = list(
            dict.fromkeys([*base_state.contradictions, *new_contradictions])
        )
        base_state.third_party_suspected = (
            base_state.third_party_suspected or detect_third_party(cleaned_text)
        )
        base_state.turn_count = min(base_state.turn_count + 1, MAX_TURNS)
        if cleaned_text:
            base_state.history.append(cleaned_text)
        combined_flags = list(dict.fromkeys([*base_state.red_flags, *red_check.matched_ids]))
        combined_messages = list(
            dict.fromkeys([*base_state.action_messages, *red_check.action_messages])
        )
        base_state.red_flags = combined_flags
        base_state.action_messages = combined_messages
        reason = (
            "reassess_red_flag_escalation"
            if red_check.is_emergency
            else "reassess_sticky_emergency"
        )
        situation = (
            f"Tái đánh giá phát hiện cờ đỏ mô phỏng: {', '.join(combined_flags)}."
            if combined_flags
            else "Tái đánh giá từ mức emergency: không được phép hạ mức."
        )
        output = _build_emergency_output(
            base_state,
            combined_flags,
            combined_messages,
            situation=situation,
            reason=reason,
            sbar_builder=sbar_builder,
        )
        base_state.previous_level = "emergency"
        return output, base_state

    if not improved:
        obs, details, new_contradictions = extract_observations(
            cleaned_text,
            base_state.observations,
            base_state.observation_details,
            source_message_id=source_message_id,
        )
        base_state.observations = obs
        base_state.observation_details = details
        base_state.contradictions = list(
            dict.fromkeys([*base_state.contradictions, *new_contradictions])
        )
        base_state.third_party_suspected = (
            base_state.third_party_suspected or detect_third_party(cleaned_text)
        )
        base_state.turn_count = min(base_state.turn_count + 1, MAX_TURNS)
        if cleaned_text:
            base_state.history.append(cleaned_text)
        base_state.previous_level = "doctor"

        sbar = sbar_builder(
            situation="Tái đánh giá mô phỏng: người dùng báo chưa đỡ sau 48 giờ giả lập.",
            previous_level=previous_level,
            level="doctor",
            observations=obs,
            red_flags=[],
            contradictions=base_state.contradictions,
            third_party_suspected=base_state.third_party_suspected,
            reason="not_improved_after_simulated_48h",
        )
        output = TriageTurnOutput(
            stage="classified",
            level="doctor",
            questions=[],
            observations=dict(obs),
            observation_details=dict(details),
            red_flags=[],
            action_messages=[],
            otc_group_ids=[],
            sbar=sbar,
            turn_count=base_state.turn_count,
            max_turns=MAX_TURNS,
            synthetic=True,
            clinical_use=False,
            reason="not_improved_after_simulated_48h",
        )
        return output, base_state

    if adapter is None:
        obs, details, new_contradictions = extract_observations(
            cleaned_text,
            base_state.observations,
            base_state.observation_details,
            source_message_id=source_message_id,
        )
        base_state.observations = obs
        base_state.observation_details = details
        base_state.contradictions = list(
            dict.fromkeys([*base_state.contradictions, *new_contradictions])
        )
        base_state.third_party_suspected = (
            base_state.third_party_suspected or detect_third_party(cleaned_text)
        )
        base_state.turn_count = min(base_state.turn_count + 1, MAX_TURNS)
        if cleaned_text:
            base_state.history.append(cleaned_text)
        base_state.previous_level = previous_level

        sbar = (
            sbar_builder(
                situation="Tái đánh giá mô phỏng: người dùng báo đã đỡ, giữ nguyên mức hiện tại.",
                previous_level=previous_level,
                level=previous_level,
                observations=obs,
                red_flags=[],
                contradictions=base_state.contradictions,
                third_party_suspected=base_state.third_party_suspected,
                reason="improved_keep_previous_level",
            )
            if previous_level == "doctor"
            else None
        )
        output = TriageTurnOutput(
            stage="classified",
            level=previous_level,
            questions=[],
            observations=dict(obs),
            observation_details=dict(details),
            red_flags=[],
            action_messages=[],
            otc_group_ids=[],
            sbar=sbar,
            turn_count=base_state.turn_count,
            max_turns=MAX_TURNS,
            synthetic=True,
            clinical_use=False,
            reason="improved_keep_previous_level",
        )
        return output, base_state

    return run_triage_turn(
        cleaned_text,
        base_state,
        adapter=adapter,
        source_message_id=source_message_id,
        sbar_builder=sbar_builder,
    )
