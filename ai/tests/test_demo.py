"""Tests cover simulated transitions only, not medical performance."""
import pytest
from ai.triage.demo import decide
from ai.triage.catalog import fixture_flags

CASES={"home":"self_care","pharmacy":"pharmacist","handoff":"doctor","alert":"emergency"}

@pytest.mark.parametrize("case,level",CASES.items())
def test_initial(case,level):
    result=decide(case)
    assert result["level"]==level
    assert bool(result["sbar"]) == (level in ("doctor","emergency"))

@pytest.mark.parametrize("previous",CASES.values())
@pytest.mark.parametrize("case",CASES)
def test_transition(previous,case):
    result=decide(case,previous)
    expected="emergency" if previous=="emergency" or case=="alert" else "doctor"
    assert result["level"]==expected
    assert result["sbar"]==dict(S=case,B=previous,A=expected,R="demo_review")
    assert not result.get("otc_group_ids")

def test_explicit_demo_negation():
    assert not fixture_flags("Tôi không đau ngực và không khó thở")
    assert "RF_CHEST_PAIN_CARDIAC" in fixture_flags("Đau tức ngực, khó thở")
    assert "RF_CHEST_PAIN_CARDIAC" in fixture_flags("Không sốt, đau ngực kèm khó thở")
