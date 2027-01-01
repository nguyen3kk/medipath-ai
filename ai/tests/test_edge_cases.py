"""Edge-case, 4-initial/16-transition matrix, and SBAR non-blocking tests (Day 3)."""

import pytest

from ai.triage.conversation import (
    SessionState,
    reassess_triage,
    run_triage_turn,
)
from ai.triage.demo import LEVEL, decide

CASE_TEXTS = {
    "home": "Em bị đau họng nhẹ, sổ mũi trong, không sốt từ sáng nay.",
    "pharmacy": "Tôi bị ho khan, ngạt mũi nhẹ 2 ngày.",
    "handoff": "Tôi bị sốt cao và đau đầu, không có chấm xuất huyết.",
    "alert": "Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.",
}


class _TimeoutAdapter:
    def generate(self, user_text, state, next_turn_count):
        raise TimeoutError("simulated reassessment timeout")


@pytest.mark.parametrize("case,expected", LEVEL.items())
def test_demo_and_reassess_four_initial_cases(case, expected):
    demo_res = decide(case)
    assert demo_res["level"] == expected
    assert bool(demo_res["sbar"]) == (expected in ("doctor", "emergency"))

    conv_res, _ = run_triage_turn(CASE_TEXTS[case])
    assert conv_res.level == expected
    assert conv_res.otc_group_ids == []
    assert bool(conv_res.sbar) == (expected in ("doctor", "emergency"))


@pytest.mark.parametrize("previous", tuple(LEVEL.values()))
@pytest.mark.parametrize("case", tuple(LEVEL.keys()))
def test_sixteen_transitions_match_spec_for_demo_and_conversation(previous, case):
    expected = "emergency" if previous == "emergency" or case == "alert" else "doctor"

    demo_res = decide(case, previous)
    assert demo_res["level"] == expected
    assert demo_res["sbar"] == {"S": case, "B": previous, "A": expected, "R": "demo_review"}

    conv_res, conv_state = reassess_triage(
        CASE_TEXTS[case],
        previous_level=previous,
        improved=False,
    )
    assert conv_res.level == expected
    assert conv_res.stage == ("emergency" if expected == "emergency" else "classified")
    assert conv_res.sbar is not None
    assert set(conv_res.sbar.model_dump().keys()) == {"S", "B", "A", "R"}
    assert previous in conv_res.sbar.B
    assert conv_res.otc_group_ids == []
    assert conv_state.previous_level == expected
    if case == "alert":
        assert "RF_CHEST_PAIN_CARDIAC" in conv_res.red_flags


def test_negation_during_reassessment_does_not_false_escalate_to_emergency():
    out, _ = reassess_triage(
        "Tôi không đau ngực và không khó thở, nhưng vẫn hơi mệt",
        previous_level="self_care",
        improved=False,
    )
    assert out.stage == "classified"
    assert out.level == "doctor"
    assert out.red_flags == []
    assert out.sbar is not None


def test_third_party_description_clarifies_without_blocking_emergency():
    out, state = run_triage_turn("Bố tôi bị sốt cao và đau đầu")
    assert state.third_party_suspected is True
    assert out.stage == "questioning"
    assert out.level is None
    assert any("người khác" in q for q in out.questions)

    out_emerg, state_emerg = run_triage_turn(
        "Bố tôi đang đau tức ngực dữ dội lan lên tay trái và khó thở"
    )
    assert state_emerg.third_party_suspected is True
    assert out_emerg.stage == "emergency"
    assert out_emerg.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out_emerg.red_flags


def test_contradiction_is_tracked_and_asks_for_clarification():
    out1, state1 = run_triage_turn("Tôi bị sốt cao")
    assert state1.observations["fever_high"] == "present"
    assert out1.stage == "questioning"

    out2, state2 = run_triage_turn("À thật ra tôi không sốt", state1)
    assert "fever_high" in state2.contradictions
    assert out2.stage == "questioning"
    assert out2.observations["fever_high"] == "unknown"
    assert any("mâu thuẫn" in q for q in out2.questions)


def test_symptom_change_mid_episode_escalates_to_emergency():
    out1, state1 = run_triage_turn(CASE_TEXTS["home"])
    assert out1.level == "self_care"

    out2, state2 = run_triage_turn("Giờ tôi bị đau ngực kèm khó thở", state1)
    assert out2.stage == "emergency"
    assert out2.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out2.red_flags
    assert state2.previous_level == "emergency"


def test_reassess_timeout_when_improved_returns_unavailable():
    out, _ = reassess_triage(
        "Tôi đã đỡ hơn",
        previous_level="self_care",
        improved=True,
        adapter=_TimeoutAdapter(),
    )
    assert out.stage == "unavailable"
    assert out.level is None


def test_sbar_contains_only_recorded_facts_and_no_medication():
    state = SessionState(
        observations={"sore_throat": "present", "fever_high": "absent", "petechiae": "unknown"},
    )
    out, _ = reassess_triage(
        "Chưa đỡ sau 48 giờ giả lập",
        previous_level="self_care",
        state=state,
        improved=False,
    )
    assert out.sbar is not None
    joined = " ".join(out.sbar.model_dump().values()).lower()
    assert "present: sore_throat" in joined
    assert "absent: fever_high" in joined
    assert "unknown: petechiae" in joined
    for forbidden in ("paracetamol", "ibuprofen", "aspirin", "uống thuốc"):
        assert forbidden not in joined


def test_sbar_failure_never_blocks_emergency_alert():
    def _failing_sbar(**kwargs):
        raise RuntimeError("SBAR generation failed")

    out, state = run_triage_turn(
        CASE_TEXTS["alert"],
        sbar_builder=_failing_sbar,
    )
    assert out.stage == "emergency"
    assert out.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out.red_flags
    assert out.sbar is None
    assert state.previous_level == "emergency"

    out2, _ = reassess_triage(
        CASE_TEXTS["alert"],
        previous_level="self_care",
        sbar_builder=_failing_sbar,
    )
    assert out2.stage == "emergency"
    assert out2.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out2.red_flags
    assert out2.sbar is None


def test_handoff_petechiae_present_classifies_doctor_immediately():
    out1, state1 = run_triage_turn(
        "Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người."
    )
    assert out1.stage == "questioning"
    assert out1.level is None
    assert out1.observations["petechiae"] == "unknown"

    out2, state2 = run_triage_turn("Có chấm xuất huyết", state1)
    assert out2.stage == "classified"
    assert out2.level == "doctor"
    assert out2.observations["petechiae"] == "present"
    assert out2.questions == []
    assert out2.sbar is not None
    assert out2.turn_count == 2
    assert out2.reason == "suspected_dengue_petechiae_present"
    assert state2.previous_level == "doctor"


def test_reassess_improved_true_keeps_previous_level_and_never_downgrades_emergency():
    out_self, state_self = reassess_triage(
        "Tôi đã đỡ hơn",
        previous_level="self_care",
        improved=True,
    )
    assert out_self.stage == "classified"
    assert out_self.level == "self_care"
    assert out_self.sbar is None
    assert out_self.reason == "improved_keep_previous_level"
    assert state_self.previous_level == "self_care"

    out_pharm, _ = reassess_triage(
        "Tôi đã đỡ hơn",
        previous_level="pharmacist",
        improved=True,
    )
    assert out_pharm.stage == "classified"
    assert out_pharm.level == "pharmacist"
    assert out_pharm.sbar is None

    out_doc, _ = reassess_triage(
        "Tôi đã đỡ hơn",
        previous_level="doctor",
        improved=True,
    )
    assert out_doc.stage == "classified"
    assert out_doc.level == "doctor"
    assert out_doc.sbar is not None
    assert "doctor" in out_doc.sbar.B

    out_emerg, _ = reassess_triage(
        "Tôi đã đỡ hơn",
        previous_level="emergency",
        improved=True,
    )
    assert out_emerg.stage == "emergency"
    assert out_emerg.level == "emergency"

    out_esc, _ = reassess_triage(
        "Tôi đã đỡ hơn nhưng giờ đau ngực kèm khó thở",
        previous_level="self_care",
        improved=True,
    )
    assert out_esc.stage == "emergency"
    assert out_esc.level == "emergency"
    assert "RF_CHEST_PAIN_CARDIAC" in out_esc.red_flags


def test_p3_handoff_unknown_five_turns_contract():
    state = SessionState()
    out, state = run_triage_turn(
        "Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người.",
        state,
    )
    assert out.stage == "questioning"
    assert out.turn_count == 1

    for turn in range(2, 5):
        out, state = run_triage_turn("Chưa rõ có chấm xuất huyết", state)
        assert out.stage == "questioning"
        assert out.level is None
        assert out.turn_count == turn
        assert out.observations["petechiae"] == "unknown"

    out5, state5 = run_triage_turn("Chưa rõ có chấm xuất huyết", state)
    assert out5.stage == "classified"
    assert out5.level == "doctor"
    assert out5.turn_count == 5
    assert out5.sbar is not None
    assert state5.previous_level == "doctor"
