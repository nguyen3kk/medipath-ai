# Bộ kịch bản kiểm thử MediPath (`docs/test-cases.md`)

**Mục đích** — Giữ sáu tình huống của nhóm, tách dữ liệu cho MVP và phép thử chạy được ngay. Các câu tiếng Việt là dữ liệu giả phục vụ thiết kế, không gửi vào API hiện tại. Kết quả mong đợi là yêu cầu phần mềm, chưa được xác nhận là tiêu chuẩn lâm sàng.

## 1. Chuẩn bị

- Chạy từ thư mục chứa AGENTS.md. Dùng DB thử nghiệm riêng. Bỏ biến TEST_DATABASE_URL khi chạy SQLite độc lập. Không trỏ tới cơ sở dữ liệu có hồ sơ thật.
- Dữ liệu gốc có hai hồ sơ giả. API hiện gắn cố định với tài khoản An. Bình chỉ dùng để kiểm tra tách chủ sở hữu, chưa thể chọn từ giao diện.
- Chạy trực tiếp bằng [hướng dẫn tích hợp](integration.md). Mở web ở localhost:3000 và Swagger ở localhost:8000/docs.
- Với từng ca ghi mã đợt E, phiên S, đánh giá A và số thứ tự seq. Không ghi token chia sẻ. Dùng E của TC01 cho cả TC05 và TC06 trong cùng lần chạy.

## 2. Sáu ca nghiệp vụ bắt buộc

| Ca | Đầu vào dự kiến của MVP | Phép thử hiện tại | Phạm vi |
|---|---|---|---|
| TC01 | An, tình huống triệu chứng nhẹ | home | Kiểm tra phiên đầu |
| TC02 | An, triệu chứng giao thoa và trả lời phủ định | home và đọc observations | Chưa hiểu hội thoại |
| TC03 | Bình, hồ sơ khác tài khoản mặc định | pharmacy | Chưa xử lý theo hồ sơ Bình |
| TC04 | Câu cảnh báo mẫu tim mạch | alert | So khớp mã rule và mức |
| TC05 | Tiếp tục TC01 khi chưa đỡ | reassess với home | Kiểm tra liên kết và SBAR |
| TC06 | Chia sẻ đợt có hai phiên | shares → đọc → thu hồi | Kiểm tra vòng đời link |

### TC01 — Khởi tạo đợt và lưu hồ sơ tại thời điểm đánh giá

**Ca MVP.** An mô tả “Em bị đau họng nhẹ, sổ mũi trong, không sốt từ sáng nay.” Trong hội thoại giả lập tương lai, kiểm tra ít nhất một câu làm rõ, phân biệt phủ định và chưa rõ. Không tự tạo tư vấn thuốc.

**Bước chạy.** Chọn Tự chăm sóc hoặc gửi POST /triage/start với `{"case":"home"}`. Lưu episode_id thành E.

**Mong đợi.** HTTP 201, seq bằng 1, level bằng self_care, sbar bằng null. Có một dòng episodes và một phiên gắn với E. Kiểm tra assessments.health_profile_snapshot được lấy từ hồ sơ mẫu. Tạo đợt khác không được đổi kết quả của E.

### TC02 — Triệu chứng phủ định và dữ liệu chưa rõ

**Ca MVP.** “Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người.” Câu tiếp theo “Không có chấm xuất huyết”. Mong đợi chỉ ghi absent cho triệu chứng bị phủ định. Dấu hiệu chưa hỏi vẫn là unknown. Không suy ra bệnh từ một câu phủ định.

**Bước chạy.** Gọi start với home, đối chiếu ba mã demo_a, demo_b, demo_c ở giao diện, JSON và bảng symptoms theo session_id.

**Mong đợi.** Ba giá trị lần lượt là present, absent, unknown. UI hiện Có, Không, Chưa rõ. Không gán severity cho absent hoặc unknown. Dữ liệu hiện được gán sẵn nên chưa chứng minh năng lực trích xuất lời nói.

### TC03 — Phân tuyến dược sĩ và giới hạn hồ sơ

**Ca MVP.** Bình hỏi “Tôi bị ho khan, ngạt mũi nhẹ 2 ngày, muốn hỏi mua thuốc hỗ trợ.” Khi có chức năng đổi hồ sơ, xác minh đúng người trước khi đọc dị ứng và tình trạng thai kỳ. Cần quy tắc chuyên môn đã duyệt trước khi kiểm thử hướng dẫn thuốc.

**Bước chạy.** Gửi `{"case":"pharmacy"}` tới start, sau đó GET /providers. Thử thêm trường user_id vào body start.

**Mong đợi.** Mức pharmacist và action pharmacy_connect, danh mục chứa cơ sở loại pharmacy. Trường ngoài hợp đồng bị từ chối 422. Không trả danh sách thuốc và không thay đổi chủ đợt. Không coi đây là ca đánh giá thai kỳ đã hoàn thành.

### TC04 — Ưu tiên cảnh báo độc lập

**Câu mẫu cố định.** “Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.”

**Bước chạy.** Gửi `{"case":"alert"}` tới start. Kiểm tra red_flags, level, sbar, hàng care_actions và giao diện.

**Mong đợi.** Danh sách cờ có RF_CHEST_PAIN_CARDIAC, mức emergency, có SBAR, action emergency_alert, follow_up_at null. Tiêu đề đỏ và không có nút Chưa đỡ. Dùng API thử reassess với home, mức phải giữ emergency. Thử fixture_flags với chuỗi demo phải trả mảng rỗng.

**Chưa đạt phạm vi MVP** nếu chỉ kiểm tra màu sắc. Cần thêm ca phủ định, lỗi chính tả, mô tả người khác và lỗi hệ thống trước khi xem xét mở rộng.

### TC05 — Tái đánh giá cùng đợt

**Ca MVP.** Sau 48 giờ giả lập, người dùng chọn “Chưa đỡ / Nặng hơn”. Trong bản hiện tại không cần chờ 48 giờ, không nhập nội dung thật.

**Bước chạy.** Dùng E của TC01. Gọi POST /triage/{E}/reassess với `{"case":"home"}`. Đọc GET /episodes. Bấm mô phỏng bác sĩ tiếp nhận.

**Mong đợi.** HTTP 200, E không đổi, seq bằng 2, mã phiên và đánh giá khác TC01. Mức doctor, SBAR có S/B/A/R. Lịch sử trả session_count bằng 2, latest_level bằng doctor. follow_up_logs.improved là false và care_action_id tham chiếu hành động cũ. doctor_reviews chuyển từ pending sang completed. Không thay đổi đánh giá đầu.

### TC06 — Chia sẻ, kiểm tra phạm vi và thu hồi

1. Tạo link từ E sau TC05. Ghi nhớ id để thu hồi, dùng path để mở tab riêng tư.
2. GET URL hợp lệ trả 200 và history gồm hai phiên, không kèm snapshot hay hồ sơ của đợt khác. Kiểm tra view_count tăng một cho mỗi GET và không lưu token thô trong DB.
3. DELETE /shares/{key} trả 204. Tải lại URL cũ phải nhận 410. Tránh ghi URL còn hiệu lực vào ảnh minh chứng.
4. Tạo link riêng để thử hết hạn. Test tự động dịch đồng hồ 86.401 giây, không cần đợi một ngày. GET phải trả 410 kể cả khi chưa bấm thu hồi.

**Ngoại lệ.** Thu hồi không xóa nội dung người xem đã tải trước đó. Hiện mất nút thu hồi khi tải lại trang chủ. QR, giao diện quản lý link và phân quyền nhiều người là hạng mục tiếp theo.

## 3. Kiểm thử tự động và đối chiếu

```bash
uv run --project backend --frozen python -m pytest -q backend/tests ai/tests scripts/test_tasks.py
uv run --project backend --frozen python -m scripts.check
```

| Hàm trong backend/tests/test_flow.py | Số bài | Điều thực sự kiểm tra |
|---|---:|---|
| test_routes | 4 | Bốn mức và tập ba trạng thái triệu chứng |
| test_followup | 1 | Review sớm bị 409, tái đánh giá, tiếp nhận, link và thu hồi |
| test_override | 1 | Tăng lên emergency và không hạ mức |
| test_isolation | 1 | Health, trường dư, mã đợt không hợp lệ |
| test_expiry | 1 | Đối chiếu hash và hết hạn theo đồng hồ giả |
| test_catalog | 1 | Số lượng dữ liệu, cờ TC04 và ca đối chứng |
| test_history_owned | 1 | Loại đợt chủ khác và đếm phiên |
| test_tables | 1 | 14 bảng và dấu vết action, log, message, review |

**Tổng 11 bài backend.** V5 thêm 21 bài trong ai/tests/test_demo.py (4 đầu vào, 16 chuyển tiếp, 1 ca kiểm tra phủ định) và 1 bài cho công cụ tiến độ trong scripts/test_tasks.py. Chưa phủ hết các kiểm tra thủ công, hội thoại hay UI. Cần kiểm tra đủ [ma trận 16 chuyển tiếp](ai-triage-spec.md). Không đánh dấu hoàn thành khi chưa chạy.

## 4. Mẫu ghi lỗi

| Mã ca | Bản chạy và DB | Bước tái hiện | Mong đợi | Thực tế | Chủ trì |
|---|---|---|---|---|---|
| TCxx | commit, SQLite hoặc PostgreSQL | thao tác và case | HTTP, level, số dòng | ghi kết quả quan sát | AI, UI hoặc Backend |

Ghi lỗi cờ cảnh báo cho người 1, lỗi hiển thị cho người 2, lỗi lưu phiên hoặc phân quyền cho người 3. Không đưa dữ liệu thật vào ticket.
