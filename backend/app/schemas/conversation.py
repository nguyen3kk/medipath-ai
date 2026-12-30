"""Proposed synthetic adapter contract. No free-text patient input."""

from typing import Literal
from pydantic import BaseModel, ConfigDict, model_validator
from ai.triage.demo import Scenario


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


Presence = Literal["present", "absent", "unknown"]


class Message(StrictModel):
    case: Scenario
    session_id: str | None = None
    answer: Presence | None = None

    @model_validator(mode="after")
    def check_turn(self):
        from uuid import UUID

        if (self.session_id is None) != (self.answer is None):
            raise ValueError("Continuation requires session_id and answer together")
        if self.session_id is not None:
            self.session_id = str(UUID(self.session_id))
        return self
