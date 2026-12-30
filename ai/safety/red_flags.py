"""Deterministic red-flag rule engine separated from any LLM.

Data in data/knowledge/red_flags.json is synthetic and NOT clinically validated.
This module never suggests medications or diagnoses.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from functools import lru_cache
import json
from pathlib import Path
import re
import unicodedata

LIMITATIONS = (
    "Dữ liệu luật cảnh báo là dữ liệu mô phỏng, chưa thẩm định lâm sàng. "
    "Bộ lọc phủ định chỉ nhận diện một số mẫu phủ định trực tiếp tiếng Việt; "
    "chưa xử lý đầy đủ ngữ cảnh phức tạp, lỗi chính tả hoặc mô tả gián tiếp."
)

# Phrases that contain negation words ("không") inside an emergency symptom itself.
# Always protect them before masking explicit symptom denials.
PROTECTED_EMERGENCY_PHRASES: tuple[str, ...] = (
    "hụt hơi không nói thành câu",
    "chảy máu không cầm",
    "ngất xỉu không tỉnh",
    "không thở được",
)

# Terms whose explicit denial should mask that symptom inside the same clause.
# Ordered from longest to shortest so specific phrases match first.
DENIABLE_TERMS: tuple[str, ...] = (
    "đau bụng dữ dội vùng dưới bên phải",
    "đau hố chậu phải dữ dội",
    "sốt cao kèm lừ đừ tay chân lạnh",
    "đau ngực lan tay trái",
    "đau ngực kèm khó thở",
    "đau ngực vã mồ hôi",
    "đau ngực dữ dội",
    "nói ngọng đột ngột",
    "yếu liệt nửa người",
    "đau hố chậu phải",
    "đi ngoài phân đen",
    "bụng cứng như gỗ",
    "bóp nghẹt ngực",
    "khó thở dữ dội",
    "tím tái môi",
    "nôn ra máu",
    "ho ra máu",
    "vã mồ hôi",
    "méo miệng",
    "đau ngực",
    "khó thở",
    "thở rít",
    "co giật",
    "lơ mơ",
    "sốt",
)

_TERM_GROUP = "|".join(re.escape(term) for term in DENIABLE_TERMS)
_NEGATION_PATTERN = re.compile(
    r"(?<!\w)(?:không|chưa)\s+(?:hề\s+)?(?:bị\s+|có\s+|thấy\s+)?(?:"
    + _TERM_GROUP
    + r")(?!\w)"
)
_CHAINED_NEGATION_PATTERN = re.compile(
    r"\[denied\]\s+(?:hay|hoặc)\s+(?:(?:bị|có|thấy)\s+)?(?:"
    + _TERM_GROUP
    + r")(?!\w)"
)

_DEFAULT_RULES_PATH = (
    Path(__file__).resolve().parents[2] / "data" / "knowledge" / "red_flags.json"
)


@dataclass(frozen=True)
class RedFlagCheckResult:
    """Structured result returned by the deterministic red-flag checker."""

    matched_ids: list[str] = field(default_factory=list)
    action_messages: list[str] = field(default_factory=list)
    rules_version: str = "unknown"
    limitations: str = LIMITATIONS

    @property
    def is_emergency(self) -> bool:
        return bool(self.matched_ids)


def normalize_text(text: str) -> str:
    """Normalize Vietnamese text for deterministic matching."""
    normalized = unicodedata.normalize("NFC", text or "").lower()
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized.replace("đau tức ngực", "đau ngực")


def mask_explicit_negations(text: str) -> str:
    """Mask explicit denials of known symptoms while protecting emergency phrases."""
    s = normalize_text(text)
    if not s:
        return ""

    placeholders: dict[str, str] = {}
    for idx, phrase in enumerate(PROTECTED_EMERGENCY_PHRASES):
        norm_phrase = normalize_text(phrase)
        if norm_phrase in s:
            token = f"__medipath_protected_{idx}__"
            placeholders[token] = norm_phrase
            s = s.replace(norm_phrase, f" {token} ")

    # Mask explicit denials and immediately chained denials ("chưa thấy X hay Y").
    # Does not cross commas or contrastive conjunctions ("nhưng", "tuy nhiên").
    s = _NEGATION_PATTERN.sub(" [denied] ", s)
    while True:
        updated = _CHAINED_NEGATION_PATTERN.sub(" [denied] ", s)
        if updated == s:
            break
        s = updated

    for token, norm_phrase in placeholders.items():
        s = s.replace(token, norm_phrase)

    return re.sub(r"\s+", " ", s).strip()


@lru_cache(maxsize=1)
def load_red_flags_document() -> dict:
    """Load and validate red_flags.json without depending on catalog or LLM modules."""
    doc = json.loads(_DEFAULT_RULES_PATH.read_text(encoding="utf8"))
    rules = doc.get("rules")
    if not isinstance(rules, list) or not rules:
        raise ValueError("Empty or invalid red_flags rules")
    ids = [rule.get("id") for rule in rules]
    if any(not rule_id for rule_id in ids) or len(set(ids)) != len(ids):
        raise ValueError("Duplicate or missing red_flag rule ID")
    return doc


def check_red_flags(
    text: str,
    rules: list[dict] | None = None,
    *,
    rules_version: str | None = None,
) -> RedFlagCheckResult:
    """Check free or fixture text against deterministic red-flag rules."""
    if rules is None:
        doc = load_red_flags_document()
        active_rules = doc["rules"]
        version = str(doc.get("version", "unknown"))
    else:
        active_rules = rules
        version = rules_version or "custom"

    masked = mask_explicit_negations(text)
    if not masked:
        return RedFlagCheckResult(rules_version=version)

    matched_ids: list[str] = []
    action_messages: list[str] = []
    for rule in active_rules:
        phrases = rule.get("match_any_phrases") or []
        keys = rule.get("match_all_keywords") or []
        phrase_hit = any(normalize_text(p) in masked for p in phrases if p)
        keyword_hit = bool(keys) and all(normalize_text(k) in masked for k in keys if k)
        if phrase_hit or keyword_hit:
            matched_ids.append(rule["id"])
            message = rule.get("action_message")
            if message:
                action_messages.append(message)

    return RedFlagCheckResult(
        matched_ids=matched_ids,
        action_messages=action_messages,
        rules_version=version,
    )


def match_red_flag_ids(text: str, rules: list[dict] | None = None) -> list[str]:
    """Return only matched rule IDs for callers expecting a list[str]."""
    return check_red_flags(text, rules=rules).matched_ids
