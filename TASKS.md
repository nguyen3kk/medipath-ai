# MediPath v5 · Sprint 4 ngày

## 1. Kế hoạch thực hiện

P1 dùng Antigravity cho AI. P2 dùng Antigravity cho giao diện. P3 dùng Codex cho backend và tích hợp.
P0 là luồng bắt buộc, P1 bổ sung khi còn thời gian, P2 hoãn sau khi nộp. Cột người phụ trách dùng mã AI, FE hoặc BE.

| Ngày | AI · P1 | Frontend · P2 | Backend · P3 | Kết quả cần kiểm tra |
|---|---|---|---|---|
| 1 · Kết nối | Rà dữ liệu, kiểm tra phủ định, thống nhất JSON | Chạy UI, dựng luồng chat mẫu | Kiểm tra DB, API, Docker, chốt hợp đồng | Cả nhóm mở được demo, UI gọi API và ghi DB |
| 2 · Hội thoại | Hỏi bổ sung, kiểm tra cảnh báo, đầu ra có cấu trúc | Chat, bốn thẻ kết quả, cảnh báo, xử lý lỗi | API tin nhắn, lưu phiên và triệu chứng | Thử ba ca, đủ bốn mức, không hạ cảnh báo khi lỗi |
| 3 · Bàn giao | Tái đánh giá và SBAR | Lịch sử, diễn tiến, chia sẻ | Quyền truy cập, theo dõi, thu hồi link | Ba luồng chính chạy xuyên suốt. Khóa tính năng cuối ngày |
| 4 · Nộp bài | Chạy 15–20 tình huống, ghi giới hạn | Kiểm tra mobile, slide, video dự phòng 3 phút | Test tích hợp, build sạch, README, bản dự phòng | Tổng duyệt ba ca, kiểm tra tệp nộp và đường dẫn |

Chỉ dùng dữ liệu mô phỏng. Ngày 4 tập trung sửa lỗi chặn demo và chuẩn bị nộp bài.
Ngày là mốc của sprint, không tự đổi ngày theo thời gian máy. Xem START_HERE.md để chọn vai trò.

## 2. Việc kỹ thuật trong repo

Agent ghi theo từng vai trò sau khi kiểm tra code. Phần bên dưới do scripts/tasks.py tổng hợp.

### Tổng hợp trên nhánh hiện tại

| Phạm vi | Tổng | TODO | IN_PROGRESS | BLOCKED | REVIEW | DONE | Đã nghiệm thu |
|---|---|---|---|---|---|---|---|
| Toàn bộ việc đã ghi | 4 | 0 | 0 | 0 | 4 | 0 | 0% |
| Ngày 1 | 1 | 0 | 0 | 0 | 1 | 0 | 0% |
| Ngày 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0% |
| Ngày 3 | 1 | 0 | 0 | 0 | 1 | 0 | 0% |
| Ngày 4 | 1 | 0 | 0 | 0 | 1 | 0 | 0% |
| AI | 0 | 0 | 0 | 0 | 0 | 0 | — |
| FE | 0 | 0 | 0 | 0 | 0 | 0 | — |
| BE | 4 | 0 | 0 | 0 | 4 | 0 | 0% |

Chỉ tính các task đã ghi trong bản làm việc này. Chưa đồng bộ đủ ba nhánh thì không dùng để báo cáo tiến độ chung.

### Ngày 1

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D1-BE-001 | BE | Kiểm chứng DB, API và đề xuất hợp đồng bốn stage | P0 | REVIEW | — | uv pytest 33 → 35 đạt, scripts.check 10 paths, Compose config/up/ps OK, PostgreSQL 17 có 14 bảng/19 FK, health synthetic, web 200. Bốn mẫu qua schema P1 563a987. Chờ P2 xác nhận đầu vào. |

### Ngày 2

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D2-BE-001 | BE | Phiên hội thoại mô phỏng, quyền, giới hạn và lỗi adapter | P0 | REVIEW | D1-BE-001 | uv pytest 41 đạt, tích hợp AI 96cf0f3 111 đạt, scripts.export/check 11 paths. Thiếu PR #8 thì ca thường 503, alert vẫn emergency. P2 kiểm tra với #8 và #16. |

### Ngày 3

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D3-BE-001 | BE | Bảo vệ tái đánh giá, SBAR, chia sẻ và phản hồi lặp | P0 | REVIEW | — | uv pytest 44 đạt, tích hợp P1 114 đạt, Docker PostgreSQL 17 backend 22 đạt (test phiên chat và bootstrap dùng SQLite riêng), scripts.export/check 11 paths. P2 cần gửi expected_seq để chặn lặp, chưa kiểm thử đồng thời. |

### Ngày 4

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D4-BE-001 | BE | Chạy ba demo tích hợp và ghi phương án dự phòng | P0 | REVIEW | — | uv pytest 44 đạt, AI #8 114 đạt, scripts.check 11 paths. Compose sạch P1 96cf0f3 P2 5cda2bb P3 e3fa027. scripts.smoke_demo và Chrome đạt ba ca, 410, API giữ 8 đợt sau restart, lượt 5 doctor rồi 409. Khung chat FE dùng fixture, chưa thử tải đồng thời. Xem backend/README.md. |
