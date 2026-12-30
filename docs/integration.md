# MediPath · Hướng dẫn tích hợp

## 1. Đối chiếu tệp nguồn

| Nguồn | Vị trí và cách dùng |
|---|---|
| schema.sql | db/schema.sql, giữ 14 bảng, bỏ yêu cầu cài extension pgcrypto vì PostgreSQL 17 có gen_random_uuid. SQLAlchemy đọc cấu trúc bằng reflection trong backend/app/models/tables.py |
| seed.sql | db/seed.sql, 2 hồ sơ, 3 cơ sở, 2 bác sĩ và 1 protocol mô phỏng. Trường phê duyệt trong seed chỉ để demo |
| conditions, red_flags, otc_groups | data/knowledge, giữ nguyên nội dung. ai/triage/catalog.py kiểm tra mã trùng và tham chiếu giữa tệp. Không trả thuốc |
| AGENTS và 4 tài liệu | docs/reference lưu bản gốc, đổi tên AGENTS thành original-rules.md. Đây là tài liệu lịch sử, không phải chỉ dẫn cho agent |
| Giao diện | frontend/src/app/page.tsx và components/Observations.tsx. Lịch sử có trên trang gốc, cơ sở và thống kê xem qua Swagger |

## 2. Cách kiểm tra
1. Mở /docs trên API. GET /knowledge/summary phải trả về 5 bệnh, 5 nhóm cảnh báo, 5 nhóm OTC và clinical_use bằng false.
2. POST /triage/start với {"case":"alert"} chạy câu mẫu TC04, trả RF_CHEST_PAIN_CARDIAC. Từ khóa chỉ dùng kiểm thử ca cố định, chưa hiểu phủ định và không được dùng cho câu tự do.
3. Dùng ca home và tái đánh giá trên UI. GET /episodes phải có đợt gồm 2 phiên. Mỗi phiên ghi thông điệp mô phỏng, quan sát, snapshot, đánh giá và hành động. Tái đánh giá ghi follow_up_logs.
4. Nhấn tiếp nhận để mô phỏng ghi doctor_reviews. Không có bác sĩ thật. Chỉ chia sẻ lịch sử mẫu, link hết hạn sau 24 giờ.

Chỉ chạy trên cơ sở dữ liệu thử nghiệm mới. Không có migration từ v1. SQLite chuyển đổi kiểu dữ liệu phục vụ kiểm thử, không kiểm chứng đầy đủ enum và ràng buộc PostgreSQL. Không có xác thực đa người dùng. Không triển khai công khai. Không gọi LLM, không cung cấp chẩn đoán hoặc gợi ý thuốc.

## 3. Khởi động và kiểm tra theo thứ tự

**Cách A · Docker Compose.** Dùng khi cần kiểm tra PostgreSQL. Từ gốc repo, chạy các lệnh sau bằng Docker có Compose.

```bash
docker compose config --quiet
docker compose up --build -d
docker compose ps
docker compose logs --tail 60 api
```

Chờ DB và API sẵn sàng rồi mở http://localhost:3000 và http://localhost:8000/docs. Dừng bằng `docker compose down`. Giữ volume khi cần kiểm tra lại lịch sử. Tránh chia sẻ log có chứa đường dẫn token.

**Cách B · Chạy nhanh.** Dùng Python 3.12, uv, Node 24 và pnpm 11.25.0. Chạy hai cửa sổ lệnh từ thư mục gốc, không dùng DB ngoài.

```bash
# Terminal 1
uv run --project backend --frozen python -m uvicorn backend.app.main:app --no-access-log
```

```bash
# Terminal 2
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend dev
```

API mặc định tạo medipath-v2.db ở thư mục làm việc. Nếu shell có DATABASE_URL từ dự án khác, bỏ biến này trước khi chạy. Không chạy hai cách cùng lúc trên cổng 3000 và 8000.

## 4. Chẩn đoán lỗi tích hợp

| Dấu hiệu | Kiểm tra trước | Hướng xử lý |
|---|---|---|
| Trang mở nhưng thao tác lỗi | GET /health, địa chỉ gọi từ trình duyệt | Dùng localhost:3000 đúng origin. Không dùng hostname nội bộ Docker từ trình duyệt |
| API dừng khi khởi động | Dòng lỗi catalog hoặc SQL | Kiểm tra JSON, mã OTC, quyền truy cập DB thử nghiệm và tên volume |
| HTTP 404 khi dùng ví dụ MediPath | Kiểm tra tiền tố, UUID và DB hiện tại | Dùng đúng /triage/start và mã trả về trong lần chạy này |
| HTTP 422 | Xem detail[].loc | Gửi duy nhất case, không thêm chief_complaint hay user_id |
| Không thấy đợt cũ | So sánh chế độ Docker với SQLite | Chọn đúng DB thay vì nạp lại seed |
| Không hiện SBAR | Kiểm tra level trong JSON | Với home dùng tái đánh giá hoặc chọn handoff để thử |
| Link mất sau tải lại | Kiểm tra có giữ id ở phiên thử không | Thu hồi bằng DELETE nếu còn id. Không ghi token thô ra file |

## 5. Cập nhật và bàn giao hợp đồng

Thay đổi endpoint trong backend trước, cập nhật test, sinh lại tài liệu máy đọc rồi mới đồng bộ kiểu TypeScript. Không chỉnh tay openapi.json.

```bash
uv run --project backend --frozen python -m scripts.export
uv run --project backend --frozen python -m scripts.check
uv run --project backend --frozen python -m pytest -q backend/tests ai/tests scripts/test_tasks.py
pnpm --dir frontend build
```

Đối chiếu [hợp đồng](api-contract.md) và [giao diện](ui-screens.md). Khi chỉ sửa mô tả thì không cần sinh lại OpenAPI. Ghi kết quả kiểm tra và giới hạn vào HANDOFF.md nếu đang bàn giao thay đổi code.
