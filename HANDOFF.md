# MediPath v5 · Nhật ký bàn giao

## Bản gốc trước khi nhóm nhận việc

- Ứng dụng cục bộ có 4 kịch bản mẫu, tái đánh giá, SBAR dạng mã, link chia sẻ, lịch sử đợt và banner cảnh báo. Dữ liệu mô phỏng, chưa có LLM thật, hội thoại tự do, xác thực nhiều người, QR hay xuất PDF.
- Kiểm tra trên môi trường phát triển gồm 11 bài backend, 21 bài logic mẫu, 1 bài quản lý tiến độ, đối chiếu OpenAPI và build Next.js. Còn cần chạy trình duyệt, Docker Compose và kiểm thử kết nối API với PostgreSQL.
- TASKS.md khởi đầu với 20 dòng kế hoạch. Các vai trò tự bổ sung công việc sau khi đọc repo. Chưa có nhiệm vụ nào được nhóm nghiệm thu.

## Nhật ký theo vai trò

Nối thêm thời gian, ngày sprint, vai trò, nhánh, ID, file đã sửa, lệnh và kết quả, phụ thuộc, giới hạn và việc tiếp theo. Không ghi khóa hoặc token.

- 2026-12-30 | Ngày 1 | P1 · AI | feat/ai-agent | D1-AI-001 | ai/safety/__init__.py, ai/safety/red_flags.py, ai/triage/catalog.py, ai/tests/test_red_flags.py, progress/AI.json, TASKS.md, HANDOFF.md | Baseline 33 passed (10 paths); sau sửa: `py -3.12 -m uv run --project backend --frozen python -m pytest -q ai/tests backend/tests scripts/test_tasks.py` -> 53 passed, 1 warning; `scripts.check` -> 10 paths. | Đã tách bộ kiểm tra cờ đỏ độc lập khỏi LLM, bảo vệ 4 cụm cấp cứu chứa "không", xử lý phủ định rõ ràng và nối tiếp bằng hay/hoặc (không nuốt "không sốt và đau ngực kèm khó thở"). | Giới hạn: dữ liệu chưa thẩm định lâm sàng, chưa xử lý lỗi chính tả/ngữ cảnh phức tạp. | Tiếp theo: D1-AI-002 chốt schema JSON 4 stage gửi P3/P2.
- 2026-12-30 | Ngày 1 | P1 · AI | feat/ai-agent | D1-AI-002 | ai/triage/schemas.py, ai/triage/stage_examples.json, ai/tests/test_schemas.py, docs/ai-triage-spec.md, progress/AI.json, TASKS.md, HANDOFF.md | `py -3.12 -m uv run --project backend --frozen python -m pytest -q ai/tests backend/tests scripts/test_tasks.py` -> 64 passed, 1 warning; `scripts.check` -> 10 paths. | Đã chốt schema Pydantic v2 `TriageTurnOutput` cho 4 stage (`questioning`, `classified`, `emergency`, `unavailable`), tạo mẫu JSON gửi P3/P2 (giữ `level` ở API, ánh xạ `care_level` ở DB, `otc_group_ids: []`, `unavailable` cấm gán `self_care`) và cập nhật `docs/ai-triage-spec.md`. | Đã push `0a5fd6e` lên `origin/feat/ai-agent`. | Tiếp theo: D2-AI-001 xây adapter hội thoại mô phỏng và guard trước/sau mô hình.
