"""Validate the supplied reference data. Never return medication suggestions."""

from pathlib import Path
import json, re, unicodedata
from functools import lru_cache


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
    """Synthetic fixtures only. Recognizes a limited set of explicit denials."""

    def norm(x):
        return re.sub(r"\s+", " ", unicodedata.normalize("NFC", x).lower()).replace(
            "đau tức ngực", "đau ngực"
        )

    s = norm(text)
    # Only mask explicit denials in known demo phrases. Never drop "không thở được".
    s = re.sub(r"\b(?:không|chưa) (?:bị |có )?(?:đau ngực|khó thở)\b", " [denied] ", s)
    out = []
    for rule in load()[1]:
        keys = rule["match_all_keywords"]
        if any(norm(p) in s for p in rule["match_any_phrases"]) or (
            keys and all(norm(k) in s for k in keys)
        ):
            out.append(rule["id"])
    return out
