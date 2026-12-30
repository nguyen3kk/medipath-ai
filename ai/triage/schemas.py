"""Pydantic v2 contracts for MediPath simulated triage turns (4 stages).

All outputs in this demo are synthetic and NOT clinically validated.
`level` is the API field name and maps to `care_level` in the database.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Stage = Literal["questioning", "classified", "emergency", "unavailable"]
CareLevel = Literal["self_care", "pharmacist", "doctor", "emergency"]
Presence = Literal["present", "absent", "unknown"]

SYNTHETIC_DISCLAIMER = (
    "Dữ liệu mô phỏng, chưa thẩm định lâm sàng; không chẩn đoán hoặc gợi ý thuốc."
)


class ObservationRecord(BaseModel):
    """Structured symptom observation matching DB `symptoms` columns."""

    model_config = ConfigDict(extra="forbid")

    presence: Presence
    severity: int | None = Field(default=None, ge=1, le=10)
    source_message_id: str | None = None

    @model_validator(mode="after")
    def validate_severity_only_when_present(self) -> "ObservationRecord":
        if self.presence != "present" and self.severity is not None:
            raise ValueError("severity is only allowed when presence == 'present'")
        return self


class SbarSummary(BaseModel):
    """Structured SBAR handoff summary built strictly from session facts."""

    model_config = ConfigDict(extra="forbid")

    S: str = Field(min_length=1)
    B: str = Field(min_length=1)
    A: str = Field(min_length=1)
    R: str = Field(min_length=1)


class TriageTurnOutput(BaseModel):
    """Validated output contract across questioning, classified, emergency, unavailable."""

    model_config = ConfigDict(extra="forbid")

    stage: Stage
    level: CareLevel | None = None
    questions: list[str] = Field(default_factory=list, max_length=2)
    observations: dict[str, Presence] = Field(default_factory=dict)
    observation_details: dict[str, ObservationRecord] = Field(default_factory=dict)
    red_flags: list[str] = Field(default_factory=list)
    action_messages: list[str] = Field(default_factory=list)
    otc_group_ids: list[str] = Field(default_factory=list)
    sbar: SbarSummary | None = None
    turn_count: int = Field(default=0, ge=0, le=5)
    max_turns: int = Field(default=5, ge=1, le=5)
    synthetic: bool = True
    clinical_use: bool = False
    disclaimer: str = SYNTHETIC_DISCLAIMER
    reason: str | None = None

    @model_validator(mode="after")
    def validate_stage_invariants(self) -> "TriageTurnOutput":
        if self.otc_group_ids:
            raise ValueError("otc_group_ids must remain empty in synthetic demo")
        if self.clinical_use:
            raise ValueError("clinical_use must be False for unvalidated synthetic data")
        if self.turn_count > self.max_turns:
            raise ValueError("turn_count cannot exceed max_turns")

        for code, detail in self.observation_details.items():
            if code in self.observations and self.observations[code] != detail.presence:
                raise ValueError(f"observation mismatch for {code}")

        if self.stage == "questioning":
            if self.level is not None:
                raise ValueError("level must be null during questioning")
            if not (1 <= len(self.questions) <= 2):
                raise ValueError("questioning requires 1 to 2 follow-up questions")
            if self.sbar is not None:
                raise ValueError("sbar must be null during questioning")
            if self.red_flags:
                raise ValueError("red_flags must be empty during questioning")
        elif self.stage == "classified":
            if self.level not in ("self_care", "pharmacist", "doctor"):
                raise ValueError(
                    "classified requires level in ('self_care', 'pharmacist', 'doctor')"
                )
            if self.questions:
                raise ValueError("classified cannot ask follow-up questions")
            if self.red_flags:
                raise ValueError("red_flags must be empty for non-emergency classified")
            if self.level == "doctor" and self.sbar is None:
                raise ValueError("doctor level requires SBAR summary")
            if self.level in ("self_care", "pharmacist") and self.sbar is not None:
                raise ValueError("self_care and pharmacist must have sbar=null")
        elif self.stage == "emergency":
            if self.level != "emergency":
                raise ValueError("emergency stage requires level='emergency'")
            if self.questions:
                raise ValueError("emergency stage must stop follow-up questions")
        elif self.stage == "unavailable":
            if self.level is not None:
                raise ValueError("unavailable stage must never assign a level")
            if self.questions:
                raise ValueError("unavailable stage must not ask follow-up questions")
            if self.sbar is not None:
                raise ValueError("unavailable stage must have sbar=null")

        return self
