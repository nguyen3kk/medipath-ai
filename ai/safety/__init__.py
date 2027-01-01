"""Deterministic safety checks separated from any LLM or dialog adapter."""

from .red_flags import (
    LIMITATIONS,
    RedFlagCheckResult,
    check_red_flags,
    load_red_flags_document,
    mask_explicit_negations,
    match_red_flag_ids,
    normalize_text,
)

__all__ = [
    "LIMITATIONS",
    "RedFlagCheckResult",
    "check_red_flags",
    "load_red_flags_document",
    "mask_explicit_negations",
    "match_red_flag_ids",
    "normalize_text",
]
