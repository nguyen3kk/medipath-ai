# MediPath v5 · Báo cáo tích hợp và QA

Cập nhật 01/01/2027 · P3 · [Issue #24](https://github.com/nguyen3kk/medipath-ai/issues/24) · [PR #25](https://github.com/nguyen3kk/medipath-ai/pull/25)

**Sẵn sàng trình diễn cục bộ bằng dữ liệu mô phỏng.** Chưa nghiệm thu, chưa thẩm định y khoa, chưa đủ điều kiện dùng với bệnh nhân hay vận hành công khai.

## 1. Kiến trúc và nguồn tích hợp

| Thứ tự | Nhánh | SHA | Phạm vi |
|---|---|---|---|
| Gốc | main | 46527754f9f78a97c780e67f76768486d3b33958 | v5 |
| 1 | feat/ai-agent | 51ee4e119e8256d67fd7e9b50ef64bc6ca2482c6 | #8, 6 việc AI |
| 2 | feat/backend-data | 885dbd5b1790ffc7165fdfee7bf478a77b06e0ca | #16, 4 việc BE |
| 3 | feat/frontend-ui | c9e02aeea8c9957fb59998ab055df9faaf7898ee | #9, 10 việc FE |
| Tích hợp | integration/medipath-v5 | ddb1264 → bf343b6 → 697c359 + c9e02ae | Ghép ba nhánh, sửa tái đánh giá và bổ sung slide |

Đối chiếu Git cho thấy đủ 19 việc REVIEW trước khi thêm D4-BE-002. P1 bổ sung D4-AI-002 sau mốc 18. Chỉ HANDOFF.md và TASKS.md xung đột. Đã kiểm tra từng dòng bàn giao, ba tệp progress và 20 dòng đầu TASKS trước khi thêm việc tích hợp. Sau D4-BE-002 và lần đồng bộ D4-FE-004 từ #26 có 21 việc, gồm 6 AI, 10 FE và 5 BE. REVIEW chờ nhóm xác nhận.

Next.js 16, TypeScript và Tailwind 4 gọi FastAPI từ trình duyệt. Pydantic giới hạn đầu vào. FastAPI gọi Python trong ai/ trực tiếp, dùng luật cờ đỏ, bộ hội thoại mô phỏng và SQLAlchemy. PostgreSQL 17 lưu dữ liệu trong volume. SQLite phục vụ chạy nhanh và kiểm thử. API dùng một tài khoản mẫu cố định.

## 2. Chức năng đã chạy

- Bốn nút nhanh gọi POST /triage/start. Chat tự phát hiện POST /triage/message qua OpenAPI. Server quản lý phiên, tối đa năm lượt và chỉ nhận mã ca, mã phiên và lựa chọn có cấu trúc.
- Bốn mức self_care, pharmacist, doctor, emergency. Ca khẩn ngừng hỏi ngay. Không nhập triệu chứng tự do, không đưa gợi ý thuốc. Các màn hình hiển thị “MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ.”
- Tái đánh giá cùng đợt, phiên mới, snapshot hồ sơ theo lần đánh giá, nhật ký diễn tiến và SBAR. improved=true giữ mức trước, cờ đỏ được ưu tiên. expected_seq giúp phát hiện gửi lặp.
- Lịch sử và danh sách link qua GET /episodes?include_details=true. Link có thời hạn 24 giờ, DB lưu hash, thu hồi bằng id kể cả sau tải lại. Người có link xem được lịch sử mẫu nên cần che URL khi ghi hình.

## 3. Phân biệt thực tế và mô phỏng

| Thành phần | Giới hạn |
|---|---|
| Hội thoại | HTTP và lưu DB thật. Câu đầu vào cố định, adapter có luật mô phỏng, không gọi LLM. Bộ fixture giao diện có thể chọn riêng hoặc dùng khi API cũ thiếu route. |
| Theo dõi và bác sĩ | Mốc 48 giờ do thao tác demo. Tiếp nhận ghi DB với demo_received. Không có hẹn khám, tư vấn, gửi hồ sơ cho bác sĩ thật hay nhắc tự động. |
| Hồ sơ, cơ sở, quyền | /profile dùng fixture, /doctor là màn hình khóa quyền. Dữ liệu cơ sở là seed. Kiểm tra chủ đợt theo tài khoản mẫu không thay thế đăng nhập và phân quyền đa người dùng. |
| Chia sẻ | Link và thu hồi có hiệu lực trên server demo. Chưa có QR, PDF hoặc hệ thống xác thực công khai. |

## 4. Kết quả kiểm thử thực tế

| Phạm vi | Bằng chứng |
|---|---|
| Python 3.12 và uv frozen | 117 bài trước sửa, 120 đạt sau sửa, gồm AI, backend và scripts/test_tasks.py. Bộ đánh giá 18 tình huống mô phỏng nằm trong pytest, không cộng lần hai. |
| Hợp đồng | scripts.export và scripts.check khớp docs/openapi.json, 11 đường dẫn. |
| Compose | config, build, up --build -d --wait và ps đạt. Next.js production chạy trong image Node 24. FastAPI và DB báo healthy. |
| SQL | PostgreSQL có 14 bảng, 19 khóa ngoại, không có snapshot null ở lần truy vấn. 25 bài backend trong container đạt. test_flow dùng PostgreSQL riêng, các fixture bootstrap và chat dùng SQLite tạm. |
| Lưu phiên | Bắt đầu handoff, restart API rồi trả lời present trên PostgreSQL. Cùng session_id, kết quả doctor, tái đánh giá còn petechiae trong observations và SBAR. |
| Demo | scripts.smoke_demo và Chrome chạy ca nhẹ, ca khẩn, ca nhẹ chưa đỡ → doctor ở phiên 2, SBAR, tiếp nhận, chia sẻ, thu hồi. |
| Chrome 1280×800 và 360×800 | Thử /, /records, /profile, /doctor, /episodes/[id], /share/[token]. Không tràn ngang, có disclaimer, không có ô nhập văn bản hoạt động. Thử bằng viewport, chưa thử máy di động vật lý. |
| Chat trực tiếp | home, pharmacy, alert đạt ba mức tương ứng. handoff + present hoặc absent → doctor lượt 2. unknown liên tiếp → doctor lượt 5. Đã đỡ giữ self_care. Mở trang đợt và thu hồi link sau điều hướng đạt. |
| Lỗi | 409 thật khi trả lời phiên đã chốt hoặc gửi lại seq cũ. 410 thật sau thu hồi, hết hạn dùng đồng hồ giả trong test. 503 do mô phỏng timeout ở TestClient và chặn phản hồi mạng trong Chrome, giao diện hiện unavailable. Không gây sự cố dịch vụ thật. |

### Kiểm tra lại ngày 01/01/2027

Sau khi ghép c9e02ae, chạy lại 120 bài Python và 25 bài backend trong container (hai bộ có phần trùng), đối chiếu 11 đường dẫn, build production bằng Compose và chạy scripts.smoke_demo. Chrome 1280×800 và 360×800 đạt các luồng chat API, 409, 410, 503 mô phỏng và kiểm tra fixture TC02 trả lời Có ở lượt 2/5 mà không gọi API chat. [Bộ slide](../frontend/public/slides.html) hiển thị đủ sáu trang, có miễn trừ trách nhiệm, không tràn ngang, điều hướng ArrowRight và Home hoạt động. Mở [slide cục bộ](http://localhost:3000/slides.html) khi web đang chạy.

## 5. Lỗi và giới hạn còn lại

Ghi nhận tại ddb1264 rằng tái đánh giá sau chat thay dấu hiệu bằng demo_a/b/c. Đã sửa ở bf343b6 bằng cách nạp lượt kết thúc từ DB và gọi reassess_triage. Ba bài hồi quy kiểm tra present, absent, unknown qua hai lần theo dõi và chuyển cấp cứu. Luồng /triage/start vẫn độc lập với chat.

Chrome ghi nhận GET /favicon.ico trả 404 ở lần mở mới, đã báo P2 trên #26. Chưa phát hiện lỗi chặn ba demo trong phạm vi đã chạy. Starlette cảnh báo TestClient dùng httpx sắp ngừng được hỗ trợ. Chưa thử tải đồng thời, mạng bên ngoài, migration từ DB cũ hoặc thiết bị thật. Tài liệu v5 ban đầu mô tả 10 đường dẫn và các giới hạn cũ. Khi đối chiếu bản này dùng [OpenAPI](openapi.json) và [hợp đồng](api-contract.md).

## 6. Mức sẵn sàng demo

Dùng localhost và DB mẫu riêng. Trình diễn lần lượt ca nhẹ, ca cấp cứu, rồi chọn ca nhẹ mới và Chưa đỡ để xem SBAR. Thử tiếp nhận, tạo link và thu hồi. Nếu cần minh họa chat, chọn handoff, thử Không hoặc Chưa rõ. Kiểm tra nhãn nguồn API hay fixture trước khi trình bày. Không dùng kết quả làm bằng chứng độ chính xác y khoa.

## 7. Trước khi nộp cuộc thi Hong Kong

Đây là danh sách chuẩn bị nội bộ. Chưa có thể lệ chính thức được xác minh trong phạm vi đợt QA này.

- [ ] Nhóm review #25, xác nhận kết quả từng vai trò và quyết định cách tích hợp vào main. Tránh ghép lặp các PR thành viên.
- [ ] Đối chiếu đúng cổng thi, điều kiện dự thi, ngôn ngữ, biểu mẫu, kích thước tệp, hạn và múi giờ với thông báo của ban tổ chức.
- [ ] Rà soát bản slide sáu trang và quay video dự phòng theo [kịch bản](submission.md), che token, ghi rõ giới hạn mô phỏng và kiểm tra quyền sử dụng tài sản.
- [ ] Chạy lại trên máy trình diễn, kiểm tra quyền xem của liên kết nộp từ tài khoản khác, chỉ định người nộp và giữ xác nhận. Không đưa server demo một tài khoản lên Internet.

## 8. Chạy trên máy mới

Cài Git, Docker Desktop hoặc Docker Engine với Compose v2 hỗ trợ --wait. Dùng Linux containers. Cần mạng để lấy mã nguồn, image và gói ở lần đầu. Để trống cổng 3000 và 8000. Không dùng DB thật hoặc volume cũ.

```sh
git clone --branch integration/medipath-v5 https://github.com/nguyen3kk/medipath-ai.git
cd medipath-ai
docker compose -p medipathfresh config --quiet
docker compose -p medipathfresh up --build -d --wait
docker compose -p medipathfresh ps
```

Mở [giao diện](http://localhost:3000), [health](http://localhost:8000/health) và [Swagger](http://localhost:8000/docs). Dùng đúng localhost cho giao diện do cấu hình CORS. Để dừng và giữ dữ liệu chạy `docker compose -p medipathfresh stop`.

Để kiểm tra từ gốc repo với uv và Python 3.12, mở shell sạch không đặt DATABASE_URL hoặc TEST_DATABASE_URL. Lệnh cuối tạo ba đợt mẫu trên API đang chạy.

```sh
uv run --python 3.12 --project backend --frozen python -m pytest -q backend/tests ai/tests scripts/test_tasks.py
uv run --python 3.12 --project backend --frozen python -m scripts.check
uv run --python 3.12 --project backend --frozen python -m scripts.smoke_demo
```

Khi không có Docker, xem [cách chạy SQLite và pnpm](../backend/README.md). Dùng Node 24, pnpm 11.25.0 và Python 3.12. Phần kết quả cũ trong README đó chỉ áp dụng cho lần thử trước tích hợp.
