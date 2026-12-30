"""Validate the supplied reference data. Never return medication suggestions."""

from pathlib import Path
import json
from functools import lru_cache

from ai.safety.red_flags import match_red_flag_ids


@lru_cache
def load():
    root = Path(__file__).resolve().parents[2] / "data" / "knowledge"

    def read(k):
        return json.loads((root / (k + ".json")).read_text(encoding="utf8"))

    conditions = [
        c
        for cluster in read("conditions")["symptom_clusters"]
        for c in cluster["conditions"]
    ]
    rules = read("red_flags")["rules"]
    groups = read("otc_groups")["groups"]
    for rows, key in ((conditions, "code"), (rules, "id"), (groups, "id")):
        if not rows or len({row[key] for row in rows}) != len(rows):
            raise ValueError("Empty catalog or duplicate identifiers")
    ids = {g["id"] for g in groups}
    for c in conditions:
        if set(c["allowed_otc_group_ids"]) - ids:
            raise ValueError("Unresolved OTC reference")
    return conditions, rules, groups


def fixture_flags(text):
    """Delegate to the standalone deterministic red-flag checker."""
    return match_red_flag_ids(text, rules=load()[1])
