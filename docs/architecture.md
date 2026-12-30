# Kiến trúc và ranh giới triển khai

## 1. Sơ đồ tổng thể

![Kiến trúc](architecture.svg)

MediPath dùng Next.js cho giao diện và FastAPI cho backend. AI là module Python trong API, không mở thêm cổng. Frontend không truy cập SQL và không gọi nhà cung cấp mô hình. Các đường liền mô tả demo, đường nét đứt là phần dự kiến.

## 2. Dữ liệu hiện có

```mermaid
erDiagram
    users ||--o| health_profiles : has
    users ||--o{ episodes : owns
    users ||--o{ triage_sessions : starts
    users ||--o{ record_shares : creates
    triage_sessions ||--o{ messages : contains
    messages o|--o{ symptoms : source
    protocols o|--o{ assessments : versions
    assessments ||--o{ care_actions : suggests
    providers o|--o{ care_actions : supports
    providers o|--o{ doctors : employs
    doctors o|--o{ doctor_reviews : handles
    episodes ||--o{ follow_up_logs : tracks
    triage_sessions ||--o{ follow_up_logs : records
    care_actions o|--o{ follow_up_logs : follows
    episodes ||--o{ triage_sessions : contains
    triage_sessions ||--o{ symptoms : records
    triage_sessions ||--o{ assessments : produces
    assessments ||--o{ doctor_reviews : receives
    episodes ||--o{ record_shares : grants
```

Mỗi lần bấm Chưa đỡ tạo phiên kế tiếp, giữ episode_id, lưu triệu chứng và kết quả trong một giao dịch. Mức doctor hoặc emergency có SBAR giả. Phản hồi demo chỉ xác nhận tiếp nhận. Link hiển thị lịch sử cập nhật của một đợt, kể cả phiên mới phát sinh. Chỉ lưu hash và hạn, trả 410 sau thu hồi hoặc hết hạn. Chưa có xác thực, toàn bộ phiên dùng chung một chủ thể demo. Tránh mở ra Internet.

## 3. Bốn mục đối chiếu bảng theo dõi

| Mục | Phần mẫu | Cần làm tiếp |
|---|---|---|
| BUG-001 | SBAR và ghi phản hồi | Tài khoản bác sĩ, phân quyền, hàng đợi |
| BUG-002 | Nhiều phiên cùng đợt | Nhật ký theo dõi và xử lý ghi đồng thời |
| BUG-003 | Tạo, đọc, thu hồi link | QR, phạm vi, nhật ký, kiểm tra chủ sở hữu |
| BUG-004 | present, absent, unknown | Trích xuất có ngữ cảnh và xác nhận với người dùng |

Trạng thái Finish trong bảng gốc không xác nhận triển khai thật trong bản mẫu.

## 4. Kiến trúc đích
Hồ sơ và đồng ý → phiên hội thoại → kiểm tra cảnh báo độc lập trước mỗi lượt → thu thập thêm hoặc phân tuyến → kiểm tra đầu ra → lưu kết quả, bàn giao và theo dõi. Cảnh báo phải đi thẳng đến giao diện kể cả khi mô hình hay ghi dữ liệu gặp lỗi. Các luồng này chỉ được kích hoạt sau khi kiểm thử và thẩm định. Chưa tích hợp bệnh viện, thanh toán hoặc dữ liệu thật.

## 5. Ranh giới giữa các module

| Module | Điểm vào | Đầu vào → đầu ra | Không thuộc trách nhiệm |
|---|---|---|---|
| Next.js | frontend/src/app/page.tsx | case → gửi HTTP → hiển thị kết quả | Truy vấn SQL, giữ khóa server, tự quyết định mức |
| FastAPI | backend/app/main.py | Pydantic Input → điều phối và trả dict | Tự sửa tri thức trong JSON |
| AI giả lập | ai/triage/demo.py, catalog.py | case và mức cũ → level, observations, sbar | Tạo tài khoản, ghi DB hoặc gửi HTTP |
| Khởi tạo DB | backend/app/models/tables.py | schema.sql và seed.sql → bảng SQLAlchemy | Nâng cấp tự động DB của phiên bản cũ |
| Kiểm tra hợp đồng | scripts/export.py, scripts/check.py | app.openapi() → docs/openapi.json và kiểm tra sai lệch | Xác nhận nội dung dict khi chưa có response model |

## 6. Trình tự thực thi của một lần tái đánh giá

```mermaid
sequenceDiagram
    participant W as Next.js
    participant F as FastAPI
    participant D as Database
    participant A as AI mẫu
    W->>F: POST /triage/{eid}/reassess
    F->>D: Kiểm tra chủ đợt và đọc lịch sử
    alt Không có quyền hoặc mã sai
        F-->>W: 404
    else Có đợt hợp lệ
        F->>A: case và mức trước
        A-->>F: Kết quả giả lập
        F->>D: Ghi phiên, đánh giá, hành động và log
        D-->>F: Hoàn tất giao dịch
        F-->>W: 200 và seq mới
    end
```

Nếu một lệnh ghi thất bại trong giao dịch, không hiển thị thành công. Phía trình duyệt có thể mất kết nối sau khi DB đã ghi. Endpoint chưa có khóa chống gửi lặp nên không tự động gửi lại thao tác ghi.

## 7. Ràng buộc dữ liệu cần giữ

1. **Danh tính.** users liên kết health_profiles theo user_id. Đợt, phiên và link đều có user_id. Không dựa vào UUID khó đoán để thay cho kiểm tra quyền. Bản hiện tại chỉ có một danh tính chung.
2. **Thời gian.** seq được tính theo số đánh giá trong đợt. Ràng buộc UNIQUE hiện ở cặp session_id và seq, không trực tiếp bảo đảm duy nhất ở cấp episode. Trước khi hỗ trợ ghi đồng thời, kiểm thử hai yêu cầu trùng trên PostgreSQL.
3. **Snapshot.** assessments lưu hồ sơ tại lúc tạo, protocols lưu phiên bản mẫu. Chỉ sử dụng protocol demo cho dữ liệu giả, không suy diễn approved_at là xác nhận y khoa.
4. **Chia sẻ.** record_shares kiểm tra thời hạn và thời điểm thu hồi khi truy cập. history là dữ liệu động theo episode, không phải bản chụp tại lúc tạo link. Trước khi hỗ trợ người dùng thật cần chốt rõ phạm vi, thông báo và nhật ký truy cập.
5. **Phản hồi.** Một assessment có thể được tham chiếu bởi nhiều doctor_reviews theo schema. Demo chỉ tạo một dòng chờ khi sinh SBAR và cập nhật bằng bác sĩ mẫu. Cần tách quyết định từng bác sĩ trước khi hỗ trợ nhiều người.

## 8. Phạm vi triển khai

Docker Compose chạy web và API ở hai cổng trên loopback, PostgreSQL trong mạng Compose. SQLite dùng riêng cho vòng lặp nhanh. Không đồng bộ tự động giữa hai DB. Xem [tích hợp](integration.md) để khởi động đúng chế độ, [API](api-contract.md) để đối chiếu request và [kiểm thử](test-cases.md) trước khi bàn giao.

## 9. SQL v5 và sơ đồ quan hệ

![Sơ đồ PostgreSQL](erd.svg)

[Schema PostgreSQL](../db/schema.sql) · [Dữ liệu demo](../db/seed.sql)

### Kiến trúc hệ thống và SQL v5

Next.js → FastAPI/Pydantic → module Python và SQLAlchemy → PostgreSQL 17. SQLite chỉ dùng để chạy thử. Cấu trúc dưới đây được trích từ db/schema.sql với 14 bảng, 19 khóa ngoại, 9 kiểu ENUM và 7 chỉ mục khai báo riêng.

| Bảng | Khóa chính | Khóa ngoại → bảng cha |
|---|---|---|
| `users` | `id` | — |
| `health_profiles` | `user_id` | `user_id` → `users` |
| `episodes` | `id` | `user_id` → `users` |
| `triage_sessions` | `id` | `user_id` → `users`, `episode_id` → `episodes` |
| `messages` | `id` | `session_id` → `triage_sessions` |
| `symptoms` | `id` | `session_id` → `triage_sessions`, `source_message_id` → `messages` |
| `protocols` | `id` | — |
| `assessments` | `id` | `session_id` → `triage_sessions`, `protocol_id` → `protocols` |
| `providers` | `id` | — |
| `doctors` | `id` | `provider_id` → `providers` |
| `care_actions` | `id` | `assessment_id` → `assessments`, `provider_id` → `providers` |
| `follow_up_logs` | `id` | `episode_id` → `episodes`, `session_id` → `triage_sessions`, `care_action_id` → `care_actions` |
| `doctor_reviews` | `id` | `assessment_id` → `assessments`, `doctor_id` → `doctors` |
| `record_shares` | `id` | `user_id` → `users`, `episode_id` → `episodes` |

### Ánh xạ dữ liệu và API

- Hồ sơ nằm trong health_profiles. Khi đánh giá, sao chép sang assessments.health_profile_snapshot. Không thay đổi hồ sơ lịch sử khi cập nhật thông tin nền.
- Một episodes.id có nhiều triage_sessions. Lưu hội thoại ở messages và quan sát tại symptoms, phân biệt present, absent và unknown.
- API trả level và sbar từ assessments.care_level và doctor_handoff_summary. Ghi mức ưu tiên mới bằng đánh giá mới, không tạo đợt khác khi tái đánh giá. follow_up_logs liên kết hành động trước với phiên mới.
- Danh mục cơ sở nằm trong providers. V5 dùng care_actions.type = doctor_booking và có trường scheduled_at cho thời điểm dự kiến. Demo chỉ ghi mã hành động, chưa xác nhận lịch hẹn thật.
- Bác sĩ mô phỏng phản hồi qua doctor_reviews. record_shares lưu token_hash, expires_at và revoked_at. Chỉ dùng dữ liệu giả vì chưa có xác thực nhiều người.

### 10 đường dẫn hiện có trong OpenAPI

- `GET /health`
- `GET /knowledge/summary`
- `GET /providers`
- `GET /episodes`
- `POST /triage/start`
- `POST /triage/{eid}/reassess`
- `POST /episodes/{eid}/review`
- `POST /episodes/{eid}/shares`
- `DELETE /shares/{key}`
- `GET /share/{token}`

Mọi thay đổi DB phải kèm SQL chuyển đổi khi cần, cập nhật ERD, tài liệu API và test dữ liệu cũ. Không chạy seed trên DB thật. P3 đính kèm commit, kết quả kiểm tra và hướng dẫn cho P1, P2 trong Issue liên quan.
