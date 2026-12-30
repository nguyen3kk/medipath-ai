# Hợp đồng API (`docs/api-contract.md`)

Tài liệu thống nhất toàn bộ endpoint giữa Frontend (Người 2), Backend (Người 3) và AI Core (Người 1).

## 1. Quy ước chung
- **Base URL:** `/api`
- **Content-Type:** `application/json`
- **Auth (MVP):** Header `x-demo-user-id: <uuid>` (chế độ demo 1-click) hoặc Supabase JWT Bearer Token.
- **Format lỗi chuẩn:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Mô tả lỗi dễ hiểu",
    "details": {}
  }
}
```

---

## 2. Danh sách Endpoints

### A. Hồ sơ sức khỏe cá nhân
1. **`GET /api/health-profile`** — Lấy thông tin `users` + `health_profiles` hiện tại.
2. **`PUT /api/health-profile`** — Cập nhật bệnh nền, dị ứng, thuốc đang dùng, thai kỳ.
   - Request:
   ```json
   {
     "chronic_conditions": ["viem_da_day"],
     "allergies": ["ibuprofen"],
     "current_medications": [],
     "is_pregnant": false
   }
   ```

### B. Luồng Sàng lọc & Hội thoại AI
3. **`POST /api/triage/start`** — Bắt đầu một đợt bệnh mới (`episodes`) + phiên sàng lọc mới (`triage_sessions`) + xử lý tin nhắn triệu chứng đầu tiên.
   - Request:
   ```json
   {
     "chief_complaint": "Tôi bị sốt 39 độ từ hôm qua, đau đầu và mỏi người"
   }
   ```
   - Response (`201 Created`):
   ```json
   {
     "episode_id": "uuid",
     "session_id": "uuid",
     "stage": "questioning",
     "care_level": null,
     "reply_to_user": "Mình đã ghi nhận bạn bị sốt 39°C kèm đau đầu và mỏi người...",
     "follow_up_questions": [
       "Bạn có bị đau sau hai hốc mắt không?",
       "Trên da có chấm đỏ hoặc chảy máu chân răng không?"
     ],
     "red_flags_detected": [],
     "assessment_id": null
   }
   ```

4. **`POST /api/triage/message`** — Gửi tin nhắn tiếp theo trong phiên đang mở.
   - Request:
   ```json
   {
     "session_id": "uuid",
     "content": "Có đau sau hốc mắt nhưng chưa thấy chấm đỏ, tôi bị sốt 2 ngày rồi"
   }
   ```
   - Response (`200 OK`): Trả về trạng thái mới. Nếu `stage` là `classified` hoặc `emergency`, backend đã tự động lưu `assessments`, `care_actions` và trả kèm `assessment`, `otc_suggestions` (đã qua bộ lọc an toàn), `recommended_providers`, và `doctor_handoff_summary`.

### C. Theo dõi diễn tiến & Tái đánh giá (Bước 3)
5. **`POST /api/triage/:episodeId/reassess`** — Người dùng cập nhật diễn tiến sau khi theo dõi / dùng thuốc OTC.
   - Request:
   ```json
   {
     "care_action_id": "uuid",
     "improved": false,
     "medication_used": ["Paracetamol 500mg - 2 ngày"],
     "new_symptoms": "Hôm nay sốt tăng lên 39.5 độ và hơi khó thở",
     "note": "Đã uống hết thuốc gợi ý nhưng không đỡ"
   }
   ```
   - Response (`200 OK`): Ghi `follow_up_logs`, mở phiên tái đánh giá mới gắn cùng `episode_id`, chạy AI tái đánh giá và trả về kết quả nâng mức ưu tiên + phiếu SBAR chuyển bác sĩ.

### D. Cơ sở y tế & Bác sĩ duyệt ca
6. **`GET /api/providers?type=pharmacy|clinic|hospital&emergency=true`** — Lấy danh sách nhà thuốc / phòng khám / bệnh viện địa phương.
7. **`GET /api/doctor-reviews?status=pending`** — Danh sách hồ sơ chờ bác sĩ xem xét (cho màn hình demo Bác sĩ).
8. **`POST /api/doctor-reviews/:assessmentId`** — Bác sĩ gửi phản hồi duyệt ca.
   - Request:
   ```json
   {
     "doctor_id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1",
     "decision": "agree_ai",
     "final_care_level": "doctor",
     "note": "Đồng ý nguy cơ sốt xuất huyết ngày 2. Hẹn bệnh nhân đến xét nghiệm công thức máu trong hôm nay."
   }
   ```

### E. Lịch sử bệnh án & Chia sẻ liên cơ sở (Bước 4)
9. **`GET /api/episodes`** — Lấy toàn bộ danh sách đợt bệnh của người dùng kèm đánh giá mới nhất.
10. **`GET /api/episodes/:episodeId`** — Xem chi tiết 1 đợt bệnh (triệu chứng, lịch sử đánh giá, thuốc đã dùng, phản hồi bác sĩ).
11. **`POST /api/record-shares`** — Tạo link / mã QR chia sẻ hồ sơ có thời hạn.
    - Request:
    ```json
    {
      "episode_id": "uuid",
      "scope": "single_episode",
      "expires_in_hours": 24
    }
    ```
    - Response (`201 Created`):
    ```json
    {
      "share_id": "uuid",
      "share_url": "http://localhost:3000/share/<raw_token>",
      "expires_at": "2026-12-30T12:00:00Z"
    }
    ```
    *(Lưu ý bảo mật: DB chỉ lưu `SHA-256(raw_token)` vào cột `token_hash`.)*
12. **`GET /api/share/:token`** — Truy cập công khai chỉ đọc (read-only) cho bác sĩ ở cơ sở y tế khác (kiểm tra `expires_at` & `revoked_at`, tăng `view_count`).
