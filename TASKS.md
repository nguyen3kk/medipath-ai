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
| Toàn bộ việc đã ghi | 10 | 0 | 0 | 0 | 10 | 0 | 0% |
| Ngày 1 | 3 | 0 | 0 | 0 | 3 | 0 | 0% |
| Ngày 2 | 2 | 0 | 0 | 0 | 2 | 0 | 0% |
| Ngày 3 | 2 | 0 | 0 | 0 | 2 | 0 | 0% |
| Ngày 4 | 3 | 0 | 0 | 0 | 3 | 0 | 0% |
| AI | 6 | 0 | 0 | 0 | 6 | 0 | 0% |
| FE | 0 | 0 | 0 | 0 | 0 | 0 | — |
| BE | 4 | 0 | 0 | 0 | 4 | 0 | 0% |

Chỉ tính các task đã ghi trong bản làm việc này. Chưa đồng bộ đủ ba nhánh thì không dùng để báo cáo tiến độ chung.

### Ngày 1

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D1-AI-001 | AI | Rà soát catalog, tách bộ kiểm tra cờ đỏ độc lập và test hồi quy TC04/phủ định | P0 | REVIEW | — | ai/safety/red_flags.py, ai/triage/catalog.py, ai/tests/test_red_flags.py; pytest ai/tests backend/tests scripts/test_tasks.py -> 53 passed; scripts.check -> 10 paths |
| D1-AI-002 | AI | Chốt schema JSON 4 stage, tạo mẫu JSON và cập nhật docs/ai-triage-spec.md gửi P3/P2 | P0 | REVIEW | D1-AI-001 | ai/triage/schemas.py, ai/triage/stage_examples.json, ai/tests/test_schemas.py, docs/ai-triage-spec.md; pytest -> 64 passed; scripts.check -> 10 paths |
| D1-BE-001 | BE | Kiểm chứng DB, API và đề xuất hợp đồng bốn stage | P0 | REVIEW | — | uv pytest 33 → 35 đạt, scripts.check 10 paths, Compose config/up/ps OK, PostgreSQL 17 có 14 bảng/19 FK, health synthetic, web 200. Bốn mẫu qua schema P1 563a987. Chờ P2 xác nhận đầu vào. |

### Ngày 2

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D2-AI-001 | AI | Xây adapter hội thoại mô phỏng, trích xuất trạng thái triệu chứng và guard trước/sau mô hình | P0 | REVIEW | D1-AI-002 | ai/prompts/system_prompt.py, ai/triage/sbar.py, ai/triage/conversation.py, ai/tests/test_conversation.py; pytest -> 75 passed; scripts.check -> 10 paths |
| D2-BE-001 | BE | Phiên hội thoại mô phỏng, quyền, giới hạn và lỗi adapter | P0 | REVIEW | D1-BE-001 | uv pytest 41 đạt, tích hợp AI 96cf0f3 111 đạt, scripts.export/check 11 paths. Thiếu PR #8 thì ca thường 503, alert vẫn emergency. P2 kiểm tra với #8 và #16. |

### Ngày 3

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D3-AI-001 | AI | Hoàn thiện sinh SBAR từ dữ kiện phiên, kiểm thử 16 chuyển tiếp và ca biên | P0 | REVIEW | D2-AI-001 | ai/triage/conversation.py (fix SBAR.B previous_level), ai/tests/test_edge_cases.py; pytest -> 102 passed; scripts.check -> 10 paths |
| D3-BE-001 | BE | Bảo vệ tái đánh giá, SBAR, chia sẻ và phản hồi lặp | P0 | REVIEW | — | uv pytest 44 đạt, tích hợp P1 114 đạt, Docker PostgreSQL 17 backend 22 đạt (test phiên chat và bootstrap dùng SQLite riêng), scripts.export/check 11 paths. P2 cần gửi expected_seq để chặn lặp, chưa kiểm thử đồng thời. |

### Ngày 4

| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |
|---|---|---|---|---|---|---|
| D4-AI-001 | AI | Chạy bộ đánh giá 18 kịch bản (gồm TC01-TC06 phạm vi AI) và xuất báo cáo ai/evaluation/ | P0 | REVIEW | D3-AI-001 | ai/evaluation/scenarios.json, ai/evaluation/run_eval.py, ai/evaluation/results.json, ai/evaluation/results.md, ai/tests/test_evaluation.py; eval 18/18 PASS (simulated, avg 2.785ms, max 8.762ms, 0/18 real model); pytest -> 103 passed; scripts.check -> 10 paths |
| D4-AI-002 | AI | Sửa luồng petechiae=present, đồng bộ improved=true theo P3/P2 và đối chiếu kế hoạch 6 tuần trong docs/ai-triage-spec.md | P0 | REVIEW | D4-AI-001 | ai/triage/conversation.py, ai/tests/test_edge_cases.py, docs/ai-triage-spec.md, ai/evaluation/results.{json,md}; eval 18/18 PASS (simulated, min 0.191ms, avg 0.917ms, p95 4.692ms, max 4.692ms, 0/18 real model); pytest -> 106 passed; scripts.check -> 10 paths |
| D4-BE-001 | BE | Chạy ba demo tích hợp và ghi phương án dự phòng | P0 | REVIEW | — | uv pytest 44 đạt, AI #8 114 đạt, scripts.check 11 paths. Compose sạch P1 96cf0f3 P2 5cda2bb P3 e3fa027. scripts.smoke_demo và Chrome đạt ba ca, 410, API giữ 8 đợt sau restart, lượt 5 doctor rồi 409. Khung chat FE dùng fixture, chưa thử tải đồng thời. Xem backend/README.md. |
