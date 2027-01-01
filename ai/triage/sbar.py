"""Deterministic SBAR summary builder grounded strictly in session facts.

Never adds diagnoses, medications, provider names, or unobserved symptoms.
"""

from __future__ import annotations

from typing import Mapping

from ai.triage.schemas import CareLevel, Presence, SbarSummary


def _format_group(observations: Mapping[str, Presence], target: Presence) -> str:
    items = sorted(code for code, state in observations.items() if state == target)
    return ", ".join(items) if items else "không có"


def build_sbar(
    *,
    situation: str,
    previous_level: CareLevel | None,
    level: CareLevel,
    observations: Mapping[str, Presence],
    red_flags: list[str],
    contradictions: list[str] | None = None,
    third_party_suspected: bool = False,
    reason: str | None = None,
) -> SbarSummary:
    """Build a fact-only SBAR summary for doctor or emergency handoff."""
    present_text = _format_group(observations, "present")
    absent_text = _format_group(observations, "absent")
    unknown_text = _format_group(observations, "unknown")

    flags_text = ", ".join(red_flags) if red_flags else "không có"
    notes: list[str] = []
    if reason:
        notes.append(f"lý do={reason}")
    if contradictions:
        notes.append("mâu thuẫn cần xác minh=" + ", ".join(sorted(set(contradictions))))
    if third_party_suspected:
        notes.append("lưu ý=nội dung có thể mô tả người khác")
    extra_bg = f" Ghi chú: {'; '.join(notes)}." if notes else ""

    background = (
        f"Mức trước: {previous_level or 'initial'}. "
        f"Dấu hiệu ghi nhận present: {present_text}; "
        f"absent: {absent_text}; "
        f"unknown: {unknown_text}.{extra_bg}"
    )

    if level == "emergency":
        assessment = (
            f"Phân luồng khẩn cấp (mô phỏng, chưa thẩm định): emergency. "
            f"Cờ đỏ: {flags_text}."
        )
        recommendation = (
            "Hiển thị cảnh báo gọi 115 hoặc tới khoa cấp cứu gần nhất ngay lập tức. "
            "Không trì hoãn cảnh báo để chờ hỏi thêm hay hoàn tất SBAR."
        )
    else:
        assessment = (
            f"Phân luồng sơ bộ (mô phỏng, chưa thẩm định): {level}. "
            f"Cờ đỏ: {flags_text}."
        )
        recommendation = (
            "Đề nghị người có chuyên môn xem xét trực tiếp (demo_review). "
            "Không chẩn đoán khẳng định và không tư vấn thuốc."
        )

    clean_situation = (situation or "").strip() or "Phiên sàng lọc mô phỏng."
    return SbarSummary(
        S=clean_situation,
        B=background,
        A=assessment,
        R=recommendation,
    )
