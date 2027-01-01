# Hợp đồng API MediPath (`docs/api-contract.md`)

Tài liệu dùng chung cho người 1 (AI), người 2 (Frontend) và người 3 (Backend). Ví dụ dưới đây lấy từ FastAPI TestClient trên DB mẫu mới. Các mã UUID chỉ có ý nghĩa trong lần chạy minh họa. Giá trị token đã thay bằng ký hiệu.

## 1. Quy ước chung

- **Base URL** dùng `http://localhost:8000`. Không thêm tiền tố `/api` của MediPath. Xem [OpenAPI](openapi.json) hoặc mở Swagger tại `/docs` trên cổng 8000.
- **Danh tính** dùng một tài khoản mẫu cố định trong backend. Không truyền `user_id`, `doctor_id` hoặc khóa bí mật từ trình duyệt. Bản này chưa xác thực đa người dùng.
- **Body** dùng `application/json` cho phân luồng. `/triage/start` chỉ nhận khóa `case` với một trong bốn giá trị `home`, `pharmacy`, `handoff`, `alert`. Không nhập triệu chứng tự do.
- **Định danh** giữ nguyên UUID đầy đủ khi gọi API. `eid` là mã đợt, `session_id` là mã lượt, `assessment_id` là mã đánh giá. `seq` tính từ 1 trong một đợt.
- **Đầu ra** hiện phần lớn là dict chưa khai báo response model chi tiết. Đối chiếu ví dụ, [bộ kiểm thử](test-cases.md) và `backend/app/main.py` trước khi đổi kiểu TypeScript.

## 2. Danh sách endpoint theo thứ tự chạy thử

### A. Kiểm tra kết nối

API thực hiện SELECT 1. Kết quả này chỉ xác nhận có kết nối DB, không đánh giá năng lực y khoa.

**Request** — `GET /health` · Không gửi body.

**Response** — HTTP 200

```json
{
  "mode": "synthetic"
}
```

### B. Kiểm tra kho mẫu

Đếm bản ghi sau khi kiểm tra mã trùng và liên kết OTC. Không hiển thị danh mục thuốc cho người bệnh.

**Request** — `GET /knowledge/summary` · Không gửi body.

**Response** — HTTP 200

```json
{
  "conditions": 5,
  "rules": 5,
  "groups": 5,
  "clinical_use": false
}
```

### C. Đọc danh sách cơ sở

Dữ liệu seed giả lập. Chưa hỗ trợ đặt lịch hay lọc theo khoảng cách. UI dự kiến lọc theo type hoặc has_emergency trên tập dữ liệu này.

**Request** — `GET /providers` · Không gửi body.

**Response** — HTTP 200

```json
[
  {
    "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
    "name": "Nhà thuốc An Khang (Cơ sở 1)",
    "type": "pharmacy",
    "has_emergency": false
  },
  {
    "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
    "name": "Phòng khám Đa khoa Trạm Y tế Phường",
    "type": "clinic",
    "has_emergency": false
  },
  {
    "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
    "name": "Bệnh viện Đa khoa Trung tâm Địa phương",
    "type": "hospital",
    "has_emergency": true
  }
]
```

### D. Mở một đợt mới

Tạo một đợt và phiên đầu trong cùng giao dịch. Không tự gửi lại nếu mất phản hồi vì có thể tạo hai đợt.

**Request** — `POST /triage/start`

```json
{
  "case": "home"
}
```

**Response** — HTTP 201

```json
{
  "episode_id": "2b3510ca-6999-4b3f-8590-4fbddbe492d3",
  "session_id": "1d4295ab-3f0f-45df-bad2-2c20b6e8c1fa",
  "assessment_id": "1e4da6a9-8de4-4a9a-a3b2-0cebde5e4cf1",
  "seq": 1,
  "red_flags": [],
  "level": "self_care",
  "observations": {
    "demo_a": "present",
    "demo_b": "absent",
    "demo_c": "unknown"
  },
  "sbar": null
}
```

### E. Tái đánh giá

Mẫu đường dẫn `/triage/{eid}/reassess`. Với cùng mã đợt, tạo session và assessment mới. Trong demo, home ở đây vẫn có nghĩa là chưa đỡ. So sánh seq, level, sbar với bước D.

**Request** — `POST /triage/2b3510ca-6999-4b3f-8590-4fbddbe492d3/reassess`

```json
{
  "case": "home"
}
```

**Response** — HTTP 200

```json
{
  "episode_id": "2b3510ca-6999-4b3f-8590-4fbddbe492d3",
  "session_id": "679d427a-c9df-4b2a-a5de-abd3d6658b25",
  "assessment_id": "4d6baa97-343e-4e03-8e90-b7b5072ab136",
  "seq": 2,
  "red_flags": [],
  "level": "doctor",
  "observations": {
    "demo_a": "present",
    "demo_b": "absent",
    "demo_c": "unknown"
  },
  "sbar": {
    "S": "home",
    "B": "self_care",
    "A": "doctor",
    "R": "demo_review"
  }
}
```

### F. Lấy lịch sử

Trả mảng theo UUID tăng dần. Danh sách trống trả []. Không diễn giải thứ tự này là thời gian gần nhất. Chỉ có số phiên và mức cuối, chưa có timeline chi tiết.

**Request** — `GET /episodes` · Không gửi body.

**Response** — HTTP 200

```json
[
  {
    "episode_id": "2b3510ca-6999-4b3f-8590-4fbddbe492d3",
    "session_count": 2,
    "latest_level": "doctor"
  }
]
```

### G. Mô phỏng bác sĩ xác nhận

Mẫu `/episodes/{eid}/review`. Cập nhật dòng chờ của đánh giá cuối sang completed, ghi agree_ai. Nếu chưa có SBAR, trả 409. Không gửi thông báo đến bác sĩ thật.

**Request** — `POST /episodes/2b3510ca-6999-4b3f-8590-4fbddbe492d3/review` · Không gửi body.

**Response** — HTTP 200

```json
{
  "decision": "demo_received"
}
```

### H. Tạo liên kết cho một đợt

Mẫu `/episodes/{eid}/shares`. Lưu id để thu hồi. Mở path trên host của API. Liên kết có hạn 24 giờ, bao gồm cả phiên phát sinh sau khi tạo. Không lưu token thô vào log.

**Request** — `POST /episodes/2b3510ca-6999-4b3f-8590-4fbddbe492d3/shares` · Không gửi body.

**Response** — HTTP 200

```json
{
  "id": "fc1ec739-d99b-436a-81a6-db39a5f69193",
  "path": "/share/<token>"
}
```

### I. Đọc bản chia sẻ

Mẫu `/share/{token}`. Mỗi GET hợp lệ tăng view_count, cập nhật last_viewed_at và trả Cache-Control no-store. Không dùng prefetch vì sẽ tính thêm lượt.

**Request** — `GET /share/<token>` · Không gửi body.

**Response** — HTTP 200

```json
{
  "synthetic": true,
  "history": [
    {
      "seq": 1,
      "assessment_id": "1e4da6a9-8de4-4a9a-a3b2-0cebde5e4cf1",
      "level": "self_care",
      "sbar": null
    },
    {
      "seq": 2,
      "assessment_id": "4d6baa97-343e-4e03-8e90-b7b5072ab136",
      "level": "doctor",
      "sbar": {
        "S": "home",
        "B": "self_care",
        "A": "doctor",
        "R": "demo_review"
      }
    }
  ]
}
```

### J. Thu hồi

Mẫu `/shares/{key}`. Dùng id trả ở bước H, không dùng token. Sau khi thành công, xóa link khỏi UI và thử tải lại URL ở bước I.

**Request** — `DELETE /shares/fc1ec739-d99b-436a-81a6-db39a5f69193` · Không gửi body.

**Response** — HTTP 204 · Không có body. Không gọi `response.json()`.

## 3. Hợp đồng lỗi và cách xử lý

### Link đã thu hồi

Cùng mã 410 nếu token không tồn tại hoặc hết hạn. Ngừng hiển thị và xóa dữ liệu chia sẻ cũ.

**Request** — `GET /share/<token>` · Không gửi body.

**Response** — HTTP 410

```json
{
  "detail": "Gone"
}
```

### Kịch bản ngoài danh sách

Báo lỗi tại đúng trường theo detail[].loc. Không tự suy đoán mức phân luồng.

**Request** — `POST /triage/start`

```json
{
  "case": "invalid"
}
```

**Response** — HTTP 422

```json
{
  "detail": [
    {
      "type": "literal_error",
      "loc": [
        "body",
        "case"
      ],
      "msg": "Input should be 'home', 'pharmacy', 'handoff' or 'alert'",
      "input": "invalid",
      "ctx": {
        "expected": "'home', 'pharmacy', 'handoff' or 'alert'"
      }
    }
  ]
}
```


| Tình huống | Kết quả hiện tại | Xử lý trên UI |
|---|---|---|
| Đợt không có hoặc không thuộc tài khoản mẫu | 404 | Dừng thao tác, tải lại danh sách |
| Chưa có phiếu bàn giao | 409 | Ẩn nút tiếp nhận, không tự tạo SBAR |
| Mã thu hồi sai định dạng UUID | 422 | Kiểm tra lại id thay vì dùng token |
| Mất mạng sau khi bấm nút | Không biết giao dịch đã ghi hay chưa | Cho kiểm tra lịch sử trước khi thử lại |

## 4. Hợp đồng dự kiến cho MVP — chưa triển khai

Các route sau chỉ để nhóm thống nhất trước khi viết code. Không gọi từ bản demo.

| Nghiệp vụ | Đề xuất | Đầu vào → đầu ra | Điều kiện |
|---|---|---|---|
| Xác thực | GET /me | phiên đã xác thực → id và vai trò | Không tin vai trò từ client |
| Hồ sơ | GET, PUT /health-profile | dị ứng, bệnh nền, thai kỳ, thuốc hiện dùng → bản đã lưu | Xác nhận quyền từng người và hỗ trợ chưa rõ |
| Chi tiết đợt | GET /episodes/{eid} | mã đợt → phiên, đánh giá, diễn tiến | Xác minh chủ đợt trước khi truy vấn |
| Duyệt ca | GET /doctor-reviews, POST /doctor-reviews/{assessment_id} | bộ lọc hoặc quyết định → trạng thái | Chỉ bác sĩ đã được phân công |
| Quản lý link | GET /episodes/{eid}/shares | mã đợt → id, hạn, trạng thái | Không trả token thô, hỗ trợ thu hồi sau tải lại |

Khi mở rộng, giữ `/triage/start` của demo ổn định hoặc tách phiên bản mới. Thêm schema Pydantic, test lỗi và kiểm tra quyền trước khi UI phụ thuộc vào route. Sinh lại OpenAPI bằng lệnh trong [hướng dẫn tích hợp](integration.md).

## 5. POST /triage/message · D2-BE-001

API mô phỏng tích hợp P1 và P3. Dùng Message và Outcome trong
`backend/app/schemas/conversation.py`. Lượt đầu gửi `{"case":"home"}`.
Lượt sau gửi `{"case":"home","session_id":"11111111-1111-4111-8111-111111111111","answer":"unknown"}`.
Chỉ chọn mã mô phỏng. Máy chủ xác minh chủ phiên, giữ ca ban đầu, giới hạn theo
protocol và ưu tiên cảnh báo trước khi hỏi. Không cho gửi nội dung tự do.

Bốn ví dụ đầu ra adapter (HTTP 200 thêm assessment_id (null nếu đang hỏi), episode_id và session_id khi có phiên).

Đầu ra theo [TriageTurnOutput của P1](https://github.com/nguyen3kk/medipath-ai/blob/563a987/ai/triage/schemas.py). Các ví dụ rút gọn dùng mặc định synthetic=true, clinical_use=false, otc_group_ids=[]. SBAR có thể null khi khẩn cấp.

```json
[
  {"stage":"questioning","level":null,"questions":["Dấu hiệu B trong ca mẫu?"],"observations":{"demo_b":"unknown"},"red_flags":[],"sbar":null},
  {"stage":"classified","level":"self_care","questions":[],"observations":{"demo_b":"absent"},"red_flags":[],"sbar":null},
  {"stage":"emergency","level":"emergency","questions":[],"observations":{},"red_flags":["RF_CHEST_PAIN_CARDIAC"],"sbar":{"S":"alert","B":"initial","A":"emergency","R":"demo_review"}},
  {"stage":"unavailable","level":null,"questions":[],"observations":{},"red_flags":[],"sbar":null}
]
```

200 cho ba trạng thái đầu. 503 unavailable nếu adapter lỗi, không ghi đánh giá.
422 sai schema, 404 phiên không thuộc tài khoản mẫu, 409 phiên đã chốt hoặc sai ca.
Bản tích hợp yêu cầu ai/ từ PR #8 khi khởi động. Khi adapter lỗi, trả 503 unavailable cho ca thường. Ca alert vẫn trả emergency ngay cả khi thiếu adapter. Với handoff, gửi tiếp answer là present, absent hoặc unknown cho câu hỏi mẫu. Tối đa 5 lượt. Không gửi mã người dùng hay văn bản tự do. Khi 503, giữ phiên trước và không ghi nhận lượt thất bại. /triage/start vẫn chạy độc lập.

## 6. Diễn tiến mô phỏng sau 48 giờ

POST /triage/{eid}/reassess nhận `{"case":"home","improved":true,"expected_seq":1}`.
Nếu bỏ improved, API giữ luồng chưa đỡ cũ. Báo đã đỡ giữ mức và SBAR gần nhất,
riêng alert luôn ưu tiên emergency. Phản hồi thêm improved. Mỗi lần ghi tạo phiên
và snapshot mới trong cùng đợt. Gửi expected_seq bằng seq gần nhất để từ chối
gửi lại với 409. Nếu bỏ trường này, mỗi yêu cầu được tính là một lượt mới.

GET /episodes?include_details=true thêm history (seq, assessment_id, level,
sbar, improved null ở lượt đầu) và shares (id, expires_at, revoked_at) cho chủ
đợt mẫu. Không trả lại token. Có thể thu hồi bằng id sau khi tải lại trang.
Tiếp nhận và thu hồi lặp giữ mốc thời gian đầu tiên.

### Tái đánh giá sau hội thoại

Trên nhánh tích hợp, đợt tạo bằng /triage/message dùng kết quả cuối của phiên
trước để giữ dấu hiệu và cờ đỏ khi tái đánh giá. Mỗi lượt theo dõi ghi phản hồi
mô phỏng mới. Dấu hiệu trước đó giữ nguồn tin nhắn ban đầu. Đợt mở bằng
/triage/start tiếp tục dùng bốn fixture demo. Không dùng trường case để nhập
nội dung tự do.
