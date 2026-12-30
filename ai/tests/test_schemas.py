"""Contract tests for 4-stage Pydantic schemas and stage_examples.json."""

import json
from pathlib import Path

from pydantic import ValidationError
import pytest

from ai.triage.schemas import ObservationRecord, TriageTurnOutput

EXAMPLES_PATH = Path(__file__).resolve().parents[1] / "triage" / "stage_examples.json"


def _load_examples() -> dict:
    return json.loads(EXAMPLES_PATH.read_text(encoding="utf8"))["examples"]


def test_all_stage_examples_validate():
    examples = _load_examples()
    expected_keys = {
        "questioning",
        "classified_self_care",
        "classified_pharmacist",
        "classified_doctor",
        "emergency",
        "unavailable",
    }
    assert set(examples.keys()) == expected_keys
    stages = set()
    for name, payload in examples.items():
        parsed = TriageTurnOutput.model_validate(payload)
        assert parsed.synthetic is True
        assert parsed.clinical_use is False
        assert parsed.otc_group_ids == []
        stages.add(parsed.stage)
        if name == "unavailable":
            assert parsed.level is None
    assert stages == {"questioning", "classified", "emergency", "unavailable"}


def test_observation_forbids_severity_when_not_present():
    ok = ObservationRecord(presence="present", severity=7, source_message_id="m1")
    assert ok.severity == 7
    for presence in ("absent", "unknown"):
        with pytest.raises(ValidationError):
            ObservationRecord(presence=presence, severity=3)


@pytest.mark.parametrize(
    "bad_payload",
    [
        # unavailable must never default to self_care
        {"stage": "unavailable", "level": "self_care"},
        # OTC must always be empty
        {
            "stage": "classified",
            "level": "pharmacist",
            "otc_group_ids": ["otc_paracetamol"],
        },
        # questioning requires 1..2 questions and null level
        {"stage": "questioning", "level": "self_care", "questions": ["Câu 1?"]},
        {"stage": "questioning", "level": None, "questions": []},
        {
            "stage": "questioning",
            "level": None,
            "questions": ["Câu 1?", "Câu 2?", "Câu 3?"],
        },
        # doctor requires SBAR
        {"stage": "classified", "level": "doctor", "sbar": None},
        # emergency forbids follow-up questions
        {"stage": "emergency", "level": "emergency", "questions": ["Còn đau không?"]},
        # extra fields rejected
        {"stage": "unavailable", "level": None, "unexpected": True},
        # clinical_use cannot be true
        {"stage": "unavailable", "level": None, "clinical_use": True},
    ],
)
def test_schema_rejects_unsafe_or_invalid_outputs(bad_payload):
    with pytest.raises(ValidationError):
        TriageTurnOutput.model_validate(bad_payload)
