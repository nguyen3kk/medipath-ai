"""Tests for simulated conversation adapter, observation states, turn cap, and guards."""

import pytest

from ai.triage.conversation import (
    SessionState,
    extract_observations,
    run_triage_turn,
)


class _DowngradingAdapter:
    """Malicious/buggy adapter attempting to downgrade emergency or emit red flags silently."""

    def generate(self, user_text, state, next_turn_count):
        return {
            "stage": "classified",
            "level": "self_care",
            "questions": [],
            "observations": dict(state.observations),
            "red_flags": ["RF_CHEST_PAIN_CARDIAC"],
            "otc_group_ids": [],
            "sbar": None,
            "turn_count": next_turn_count,
            "max_turns": 5,
        }


class _OtcAdapter:
    def generate(self, user_text, state, next_turn_count):
        return {
            "stage": "classified",
            "level": "pharmacist",
            "questions": [],
            "observations": dict(state.observations),
            "red_flags": [],
            "otc_group_ids": ["otc_paracetamol"],
            "sbar": None,
            "turn_count": next_turn_count,
            "max_turns": 5,
        }


class _TimeoutAdapter:
    def generate(self, user_text, state, next_turn_count):
        raise TimeoutError("simulated timeout")


class _BadJsonAdapter:
    def generate(self, user_text, state, next_turn_count):
        return "{not valid json"


class _BadSchemaAdapter:
    def generate(self, user_text, state, next_turn_count):
        return {"stage": "classified", "level": "unknown_level"}


def test_observation_extraction_distinguishes_present_absent_unknown():
    obs, details, contradictions = extract_observations(
        "Tôi bị sốt 39 độ, đau đầu, không có chấm xuất huyết và chưa rõ đau ngực",
        source_message_id="m1",
    )
    assert obs["fever_high"] == "present"
    assert obs["headache"] == "present"
    assert obs["petechiae"] == "absent"
    assert obs["chest_pain"] == "unknown"
    assert "dyspnea" not in obs  # silence never becomes absent
    assert details["petechiae"].source_message_id == "m1"
    assert details["petechiae"].severity is None
    assert contradictions == []


def test_tc01_mild_cold_classifies_self_care():
    out, state = run_triage_turn("Em bị đau họng nhẹ, sổ mũi trong, không sốt từ sáng nay.")
    assert out.stage == "classified"
    assert out.level == "self_care"
    assert out.sbar is None
    assert out.otc_group_ids == []
    assert out.observations["sore_throat"] == "present"
    assert out.observations["runny_nose"] == "present"
    assert out.observations["fever_high"] == "absent"
    assert state.previous_level == "self_care"


def test_tc02_asks_clarifying_then_keeps_absent_and_escalates_doctor():
    out1, state1 = run_triage_turn("Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người.")
    assert out1.stage == "questioning"
    assert out1.level is None
    assert 1 <= len(out1.questions) <= 2
    assert out1.observations["petechiae"] == "unknown"

    out2, _ = run_triage_turn("Không có chấm xuất huyết", state1)
    assert out2.stage == "classified"
    assert out2.level == "doctor"
    assert out2.observations["petechiae"] == "absent"
    assert out2.observations["fever_high"] == "present"
    assert out2.sbar is not None


def test_tc03_pharmacist_returns_no_otc():
    out, _ = run_triage_turn("Tôi bị ho khan, ngạt mũi nhẹ 2 ngày, muốn hỏi mua thuốc hỗ trợ.")
    assert out.stage == "classified"
    assert out.level == "pharmacist"
    assert out.otc_group_ids == []
    assert out.sbar is None


def test_max_five_turns_escalates_to_doctor():
    state = SessionState()
    for turn in range(1, 5):
        out, state = run_triage_turn(f"Tôi hơi mệt lượt {turn}", state)
        assert out.stage == "questioning"
        assert out.level is None
        assert out.turn_count == turn
        assert 1 <= len(out.questions) <= 2

    out5, state5 = run_triage_turn("Vẫn chưa rõ thêm dấu hiệu khác", state)
    assert out5.stage == "classified"
    assert out5.level == "doctor"
    assert out5.turn_count == 5
    assert out5.sbar is not None
    assert state5.turn_count == 5


def test_pre_model_guard_stops_adapter_on_emergency():
    called = {"count": 0}

    class _SpyAdapter:
        def generate(self, user_text, state, next_turn_count):
            called["count"] += 1
            return {"stage": "classified", "level": "self_care"}

    out, state = run_triage_turn(
        "Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.",
        adapter=_SpyAdapter(),
    )
    assert called["count"] == 0
    assert out.stage == "emergency"
    assert out.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out.red_flags
    assert state.previous_level == "emergency"


def test_post_model_guard_prevents_downgrade_and_otc():
    out_flag, _ = run_triage_turn("Tôi hơi mệt", adapter=_DowngradingAdapter())
    assert out_flag.stage == "emergency"
    assert out_flag.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out_flag.red_flags

    out_otc, _ = run_triage_turn("Tôi hơi mệt", adapter=_OtcAdapter())
    assert out_otc.stage == "unavailable"
    assert out_otc.level is None
    assert out_otc.otc_group_ids == []


@pytest.mark.parametrize(
    "text,adapter,expected_reason",
    [
        ("", None, "empty_input"),
        ("Tôi bị ho khan", _TimeoutAdapter(), "adapter_error_or_timeout"),
        ("Tôi bị ho khan", _BadJsonAdapter(), "invalid_adapter_json"),
        ("Tôi bị ho khan", _BadSchemaAdapter(), "invalid_output_schema"),
    ],
)
def test_missing_input_or_bad_adapter_returns_unavailable_never_self_care(
    text, adapter, expected_reason
):
    out, _ = run_triage_turn(text, adapter=adapter)
    assert out.stage == "unavailable"
    assert out.level is None
    assert out.sbar is None
    assert out.reason == expected_reason
