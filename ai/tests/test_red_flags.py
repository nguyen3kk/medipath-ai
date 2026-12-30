"""Regression tests for standalone deterministic red-flag checking (TC04 & negations)."""

import pytest

from ai.safety.red_flags import (
    check_red_flags,
    load_red_flags_document,
    mask_explicit_negations,
    match_red_flag_ids,
)
from ai.triage.catalog import fixture_flags, load


def test_catalog_counts_and_integrity():
    conditions, rules, groups = load()
    assert len(conditions) == 5
    assert len(rules) == 5
    assert len(groups) == 5
    assert load_red_flags_document()["version"] == "1.0.0"


def test_tc04_checks_exact_rule_id_and_emergency():
    sentence = "Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi."
    result = check_red_flags(sentence)
    assert result.is_emergency is True
    assert "RF_CHEST_PAIN_CARDIAC" in result.matched_ids
    assert result.action_messages
    assert result.rules_version == "1.0.0"
    assert fixture_flags(sentence) == result.matched_ids


def test_required_negation_sentence():
    text = "Tôi không đau ngực và không khó thở"
    result = check_red_flags(text)
    assert result.is_emergency is False
    assert result.matched_ids == []
    assert fixture_flags(text) == []


@pytest.mark.parametrize(
    "text,expected_id",
    [
        ("Không sốt, đau ngực kèm khó thở", "RF_CHEST_PAIN_CARDIAC"),
        ("Tôi không đau ngực nhưng không thở được", "RF_SEVERE_DYSPNEA"),
        ("Bị méo miệng và nói ngọng đột ngột", "RF_NEUROLOGICAL"),
        ("Không nôn ra máu nhưng đi ngoài phân đen", "RF_BLEEDING_DENGUE_SHOCK"),
        ("Tôi bị chảy máu không cầm", "RF_BLEEDING_DENGUE_SHOCK"),
        ("Bệnh nhân ngất xỉu không tỉnh", "RF_NEUROLOGICAL"),
        ("Tôi hụt hơi không nói thành câu", "RF_SEVERE_DYSPNEA"),
        ("Đau hố chậu phải kèm sốt nhẹ", "RF_ACUTE_ABDOMEN"),
        ("Chưa đau ngực nhưng đau hố chậu phải dữ dội", "RF_ACUTE_ABDOMEN"),
        ("Không sốt và đau ngực kèm khó thở", "RF_CHEST_PAIN_CARDIAC"),
    ],
)
def test_all_rules_and_mixed_negations(text, expected_id):
    result = check_red_flags(text)
    assert result.is_emergency is True
    assert expected_id in result.matched_ids
    assert expected_id in fixture_flags(text)


@pytest.mark.parametrize(
    "text",
    [
        "",
        "demo",
        "Tôi không bị đau ngực dữ dội và chưa có khó thở",
        "Chưa thấy méo miệng hay co giật",
        "Không đau hố chậu phải",
        "Tôi đau hố chậu phải nhưng không sốt",
    ],
)
def test_negative_or_empty_inputs_do_not_false_trigger(text):
    assert match_red_flag_ids(text) == []
    assert fixture_flags(text) == []


def test_protected_phrases_not_stripped_by_negation_mask():
    masked = mask_explicit_negations("Tôi không đau ngực nhưng không thở được")
    assert "[denied]" in masked
    assert "không thở được" in masked
