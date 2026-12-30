"""Synthetic fixtures only. No patient text, model or medical advice."""

from typing import Literal

Scenario = Literal["home", "pharmacy", "handoff", "alert"]
LEVEL = {
    "home": "self_care",
    "pharmacy": "pharmacist",
    "handoff": "doctor",
    "alert": "emergency",
}


def decide(case: Scenario, previous: str | None = None) -> dict:
    # Simulate a deterministic safety override even during reassessment.
    if case == "alert" or previous == "emergency":
        level = "emergency"
    elif previous is not None:
        level = "doctor"  # this demo only models 'not improved'
    else:
        level = LEVEL[case]
    return {
        "level": level,
        "observations": {"demo_a": "present", "demo_b": "absent", "demo_c": "unknown"},
        "sbar": {"S": case, "B": previous or "initial", "A": level, "R": "demo_review"}
        if level in ("doctor", "emergency")
        else None,
    }
