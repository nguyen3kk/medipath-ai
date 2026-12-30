# Đặc tả AI Triage Agent & An toàn Y khoa (`docs/ai-triage-spec.md`)

Tài liệu này quy định cách triển khai tầng `src/lib/ai/` để AI Agent sàng lọc đúng luồng, không bỏ sót cờ đỏ và luôn trả JSON chuẩn.

---

## 1. Kiến trúc Xử lý 3 Tầng (Pipeline cho mỗi tin nhắn)

```text
[Tin nhắn người dùng]
        │
        ▼
(Tầng 1) Deterministic Red Flag Checker (đọc data/knowledge/red_flags.json)
        ├── KHỚP CỜ ĐỎ ──► CẮT NGANG NGAY -> care_level = "emergency", lưu DB & hiện nút gọi 115
        │
        ▼ (Không khớp cờ đỏ cứng)
(Tầng 2) LLM Structured Triage Agent (Gemini API + context health_profiles + conditions.json)
        ├── stage = "questioning" (tối đa 5 lượt hỏi) -> hỏi 1–2 câu phân biệt biến thể / loại trừ cờ đỏ
        ├── stage = "emergency"   (LLM phát hiện cờ đỏ ngữ nghĩa) -> kích hoạt cảnh báo đỏ ngay
        └── stage = "classified"  -> phân loại self_care | pharmacist | doctor
        │
        ▼
(Tầng 3) Deterministic OTC Safety Filter (đọc data/knowledge/otc_groups.json + health_profiles)
        └── Loại bỏ mọi nhóm OTC vi phạm dị ứng / thai kỳ / bệnh nền / cấm NSAID khi nghi SXH
```

---

## 2. Máy Trạng thái Hội thoại (State Machine)
- **Số lượt hỏi tối đa (`max_followup_turns`):** 5 lượt. Sau 5 lượt vẫn còn mơ hồ -> mặc định chuyển `care_level = "doctor"` (nguyên tắc thận trọng: *safe fallback*).
- **Quy tắc hỏi phân biệt biến thể:** Khi triệu chứng khớp một cụm giao thoa trong `conditions.json` (VD: sốt + đau đầu), AI bắt buộc hỏi tối thiểu 1 câu loại trừ dấu hiệu nặng/biến thể (VD: hỏi chấm xuất huyết, đau sau hốc mắt cho sốt xuất huyết) và ghi triệu chứng phủ định vào DB với `presence = "absent"`.
- **Quy tắc tái đánh giá (`reassess`):** Khi người dùng báo *"Không thuyên giảm / Nặng hơn"* từ một đợt `self_care` hoặc `pharmacist`:
  1. Nạp lại lịch sử `symptoms`, `assessments` trước đó và `follow_up_logs` (thuốc đã dùng).
  2. AI hỏi sâu thêm 1–2 câu về triệu chứng mới xuất hiện.
  3. Mặc định ưu tiên nâng mức tối thiểu lên `doctor` (hoặc `emergency` nếu có cờ đỏ) và bắt buộc sinh `doctor_handoff_summary` theo chuẩn **SBAR**.

---

## 3. System Prompt Chuẩn (Mẫu)

```text
Bạn là MediPath AI — trợ lý sàng lọc triệu chứng sơ bộ và phân luồng y tế tuyến cơ sở tại Việt Nam.
NGUYÊN TẮC BẮT BUỘC:
1. Bạn KHÔNG PHẢI bác sĩ. Không bao giờ khẳng định chẩn đoán chắc chắn và TUYỆT ĐỐI KHÔNG kê đơn thuốc hay gợi ý kháng sinh.
2. Luôn đọc hồ sơ sức khỏe nền (dị ứng, bệnh nền, thai kỳ) trước khi đưa ra hướng dẫn.
3. Khi triệu chứng có thể trùng giữa bệnh nhẹ và bệnh nguy hiểm (VD: cảm lạnh vs cúm vs sốt xuất huyết), hãy chủ động đặt 1-2 câu hỏi ngắn, dễ hiểu để phân biệt và loại trừ dấu hiệu cảnh báo.
4. Nếu phát hiện dấu hiệu nguy hiểm đe dọa tính mạng, lập tức đặt stage="emergency" và care_level="emergency", không hỏi thêm câu nào.
5. Chỉ chọn otc_group_ids nằm trong danh sách nhóm OTC cho phép được cung cấp trong ngữ cảnh.
6. Luôn trả về đúng JSON theo schema được yêu cầu, ngôn ngữ tiếng Việt thân thiện, rõ ràng.
```

---

## 4. JSON Schema Bắt buộc cho Structured Output (Zod / Gemini `responseSchema`)

```json
{
  "stage": "questioning | classified | emergency",
  "care_level": "self_care | pharmacist | doctor | emergency | null",
  "reply_to_user": "Câu trả lời tiếng Việt ngắn gọn, rõ ràng cho bệnh nhân",
  "extracted_symptoms": [
    {
      "name": "sốt cao",
      "presence": "present | absent | unknown",
      "severity": 7,
      "onset_hint": "2 ngày trước"
    }
  ],
  "suspected_conditions": [
    {
      "code": "DENGUE_SUSPECTED",
      "name": "Nghi ngờ Sốt xuất huyết",
      "likelihood": "medium",
      "note": "Sốt cao 2 ngày kèm đau đầu, cần theo dõi dấu hiệu xuất huyết"
    }
  ],
  "red_flags_detected": [],
  "follow_up_questions": [
    "Bạn có thấy chấm đỏ li ti dưới da hoặc chảy máu chân răng không?"
  ],
  "otc_group_ids": ["otc_paracetamol", "otc_oresol"],
  "self_care_instructions": [
    "Uống nhiều nước, nghỉ ngơi và đo thân nhiệt mỗi 4-6 giờ."
  ],
  "reassess_after_hours": 24,
  "doctor_handoff_summary": {
    "situation": "Nam 28 tuổi, sốt cao 39°C ngày thứ 2, đau đầu sau hốc mắt.",
    "background": "Tiền sử viêm dạ dày, dị ứng Ibuprofen.",
    "assessment": "Nghi ngờ sốt xuất huyết / cúm mùa. Chưa ghi nhận xuất huyết dưới da.",
    "recommendation": "Đề nghị bác sĩ thăm khám trực tiếp và cân nhắc xét nghiệm công thức máu/NS1."
  }
}
```
*(Ghi chú: `doctor_handoff_summary` chỉ bắt buộc điền khi `care_level` là `doctor` hoặc `emergency`, các mức khác để `null`.)*
