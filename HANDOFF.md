# MediPath v5 · Nhật ký bàn giao

## Bản gốc trước khi nhóm nhận việc

- Ứng dụng cục bộ có 4 kịch bản mẫu, tái đánh giá, SBAR dạng mã, link chia sẻ, lịch sử đợt và banner cảnh báo. Dữ liệu mô phỏng, chưa có LLM thật, hội thoại tự do, xác thực nhiều người, QR hay xuất PDF.
- Kiểm tra trên môi trường phát triển gồm 11 bài backend, 21 bài logic mẫu, 1 bài quản lý tiến độ, đối chiếu OpenAPI và build Next.js. Còn cần chạy trình duyệt, Docker Compose và kiểm thử kết nối API với PostgreSQL.
- TASKS.md khởi đầu với 20 dòng kế hoạch. Các vai trò tự bổ sung công việc sau khi đọc repo. Chưa có nhiệm vụ nào được nhóm nghiệm thu.

## Nhật ký theo vai trò

Nối thêm thời gian, ngày sprint, vai trò, nhánh, ID, file đã sửa, lệnh và kết quả, phụ thuộc, giới hạn và việc tiếp theo. Không ghi khóa hoặc token.

- 2026-12-30T15:25:31 | Ngày 1 | BE | D1-BE-001 | feat/backend-data | backend/app/schemas/conversation.py backend/tests/test_contract.py docs/api-contract.md, progress/BE.json, TASKS.md, HANDOFF.md | REVIEW | uv pytest 33 → 35 đạt, scripts.check 10 paths, Compose config/up/ps OK, PostgreSQL 17 có 14 bảng/19 FK, health synthetic, web 200. Bốn mẫu qua schema P1 563a987. Chờ P2 xác nhận đầu vào. | Connector Issues 403, chưa nghiệm thu.
- 2026-12-30T15:40:27 | Ngày 2 | BE | D2-BE-001 | feat/backend-data | backend/app/main.py backend/app/api/conversation.py backend/tests/test_message_api.py docs/api-contract.md docs/openapi.json, progress/BE.json, TASKS.md, HANDOFF.md | REVIEW | uv pytest 41 đạt, tích hợp AI 96cf0f3 111 đạt, scripts.export/check 11 paths. Thiếu PR #8 thì ca thường 503, alert vẫn emergency. P2 kiểm tra với #8 và #16. | PR #16, chờ nhóm nghiệm thu.
- 2026-12-30T15:42:27 | Ngày 3 | BE | D3-BE-001 | feat/backend-data | backend/app/main.py backend/tests/test_flow.py docs/api-contract.md docs/openapi.json, progress/BE.json, TASKS.md, HANDOFF.md | REVIEW | uv pytest 44 đạt, tích hợp P1 114 đạt, Docker PostgreSQL 17 backend 22 đạt (test phiên chat và bootstrap dùng SQLite riêng), scripts.export/check 11 paths. P2 cần gửi expected_seq để chặn lặp, chưa kiểm thử đồng thời. | PR #16, chờ nhóm nghiệm thu.
- 2026-12-30T15:45:57 | Ngày 4 | BE | D4-BE-001 | feat/backend-data | backend/README.md scripts/smoke_demo.py, progress/BE.json, TASKS.md, HANDOFF.md | REVIEW | uv pytest 44 đạt, AI #8 114 đạt, scripts.check 11 paths. Compose sạch P1 96cf0f3 P2 5cda2bb P3 e3fa027. scripts.smoke_demo và Chrome đạt ba ca, 410, API giữ 8 đợt sau restart, lượt 5 doctor rồi 409. Khung chat FE dùng fixture, chưa thử tải đồng thời. Xem backend/README.md. | PR #16, chờ nhóm nghiệm thu.
