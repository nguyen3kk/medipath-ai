# MediPath v5 · Nhật ký bàn giao

## Bản gốc trước khi nhóm nhận việc

- Ứng dụng cục bộ có 4 kịch bản mẫu, tái đánh giá, SBAR dạng mã, link chia sẻ, lịch sử đợt và banner cảnh báo. Dữ liệu mô phỏng, chưa có LLM thật, hội thoại tự do, xác thực nhiều người, QR hay xuất PDF.
- Kiểm tra trên môi trường phát triển gồm 11 bài backend, 21 bài logic mẫu, 1 bài quản lý tiến độ, đối chiếu OpenAPI và build Next.js. Còn cần chạy trình duyệt, Docker Compose và kiểm thử kết nối API với PostgreSQL.
- TASKS.md khởi đầu với 20 dòng kế hoạch. Các vai trò tự bổ sung công việc sau khi đọc repo. Chưa có nhiệm vụ nào được nhóm nghiệm thu.

## Nhật ký theo vai trò

Nối thêm thời gian, ngày sprint, vai trò, nhánh, ID, file đã sửa, lệnh và kết quả, phụ thuộc, giới hạn và việc tiếp theo. Không ghi khóa hoặc token.

- 2026-12-30T15:32:00+07:00 | Ngày 1 | FE (P2) | feat/frontend-ui | D1-FE-001 | frontend/src/types/triage.ts, frontend/src/services/api.ts, frontend/src/services/fixtures.ts, frontend/src/components/StatusViews.tsx, frontend/next-env.d.ts, progress/FE.json, TASKS.md, HANDOFF.md | Baseline: pnpm frozen OK, build OK, pytest(3.12) 33 passed, scripts.check 10 paths. Sau sửa: pnpm --dir frontend build OK (exit 0). | Đang dùng fixture cho hội thoại 4 stage do main chưa có POST /triage/message (đã đọc đề xuất P3 b7b7b12 & P1 563a987). Chưa kiểm thử trình duyệt (làm ở D4-FE-001). | Tiếp theo: D1-FE-002 dựng màn hình giới thiệu, nhãn mô phỏng, khung chat và giữ 4 ca dự phòng.
- 2026-12-30T15:35:00+07:00 | Ngày 1 | FE (P2) | feat/frontend-ui | D1-FE-002 | frontend/src/components/OnboardingCard.tsx, frontend/src/components/ChatFrame.tsx, frontend/src/app/globals.css, frontend/src/app/page.tsx, progress/FE.json, TASKS.md, HANDOFF.md | pnpm --dir frontend build OK (exit 0); đã trả lời ACK & READY trên Issue #4 cho P1. | Đã giữ nguyên 4 nút chọn ca dự phòng gọi trực tiếp POST /triage/start; khung chat mới hiển thị trạng thái chờ POST /triage/message (chưa có tương tác lượt). Chưa chạy trình duyệt. | Tiếp theo: D2-FE-001 hoàn thiện hội thoại mô phỏng (lựa chọn nhanh, 5 lượt, unavailable) và 4 thẻ phân luồng ưu tiên banner cấp cứu.