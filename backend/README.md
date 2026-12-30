# MediPath · Chạy và kiểm tra bản demo cục bộ

Chạy từ gốc repository. Chỉ dùng dữ liệu mô phỏng trên máy cá nhân.
Không có xác thực đa người dùng, tư vấn thuốc, LLM hoặc dịch vụ y tế thật.

## Docker Compose

Chọn tên project mới để có volume PostgreSQL 17 riêng, kiểm tra cổng
3000 và 8000 đang trống. Giữ nguyên các volume đã có.

```sh
docker compose -p medipathdemo config --quiet
docker compose -p medipathdemo up --build -d --wait
docker compose -p medipathdemo ps
uv run --project backend --frozen python -m scripts.smoke_demo
```

Mở http://localhost:3000 và http://localhost:8000/docs. Script ghi ba đợt mẫu
và thu hồi link do chính nó tạo. Dừng bằng `docker compose -p medipathdemo stop`.

## Dự phòng không có Docker

Dùng Python 3.12, uv, Node 24 và pnpm 11.25.0. Trong PowerShell chọn SQLite mới
trước khi khởi động. Không dùng DATABASE_URL từ hệ thống khác.

```powershell
$env:DATABASE_URL = "sqlite:///demo-$([guid]::NewGuid()).db"
$env:APP_ENV = "development"
uv run --project backend --frozen python -m uvicorn backend.app.main:app --no-access-log
```

Ở cửa sổ thứ hai, chạy `pnpm --dir frontend install --frozen-lockfile` rồi
`pnpm --dir frontend dev`. Nếu chỉ có backend, dùng Swagger hoặc script ở trên.

## Biên bản kiểm thử D4-BE-001

Bản dựng riêng ghép thư mục backend của e3fa027, ai của 96cf0f3 và frontend
của 5cda2bb. Bản 3d015c6 của P2 chỉ đổi tài liệu và tiến độ. Không merge nhánh.

| Kiểm tra | Kết quả |
|---|---|
| pytest backend/tests ai/tests scripts/test_tasks.py | 44 đạt trên nhánh BE, 114 đạt khi dùng ai và dữ liệu P1 |
| scripts.export và scripts.check | 11 đường dẫn |
| Docker và PostgreSQL 17 mới | DB và API healthy, web chạy. 22 bài backend trong container, test_flow dùng PostgreSQL, bootstrap và chat dùng SQLite riêng |
| Chrome trên localhost | Tự chăm sóc → self_care. Cấp cứu → emergency. Ca nhẹ mới → chưa đỡ → cùng đợt, phiên 2, doctor, SBAR, tiếp nhận 200, tạo link, đọc 200, thu hồi 204 và đọc lại 410 |
| POST /triage/message trên PostgreSQL | handoff rồi unknown, giữ unknown qua 5 lượt, lượt 5 doctor, gửi tiếp 409 |
| Khởi động lại API | GET /episodes có 8 đợt trước và sau |

Bốn nút demo dùng /triage/start. Khung chat của P2 vẫn dùng fixture.
Hội thoại qua API cần mã AI của PR #8, nếu thiếu thì ca thường trả 503
và alert vẫn trả emergency. P2 chưa bật nút đã đỡ trong bản thử.
Xem [hợp đồng API](../docs/api-contract.md) để thử improved và expected_seq.
Chưa đo tải đồng thời. Starlette cảnh báo TestClient sử dụng httpx sắp bị thay thế.
Khi tích hợp, giữ đủ progress của từng vai trò rồi chạy `python scripts/tasks.py sync`.
