# Đặc tả giao diện, biên bản kiểm thử và bàn giao UX — MediPath (`docs/ui-screens.md`)

**Người phụ trách:** P2 (Frontend & UX) — nhánh `feat/frontend-ui` · PR [#9](https://github.com/nguyen3kk/medipath-ai/pull/9)  
**Đối chiếu hợp đồng:** P3 quản lý [`api-contract.md`](api-contract.md) (theo dõi #12, #13, #14) · P1 quản lý [`ai-triage-spec.md`](ai-triage-spec.md) (`ai/triage/schemas.py` ở `563a987`).

> **Miễn trừ trách nhiệm cố định trên mọi màn hình:** *"MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ."* Toàn bộ giao diện hiện chỉ sử dụng dữ liệu mô phỏng (synthetic), không nhập dữ liệu bệnh nhân thật, không hiển thị danh mục thuốc OTC và không thay thế quyết định chuyên môn.

---

## 1. Kiến trúc màn hình & Component đã triển khai

### Các route Next.js 16 (App Router)
| Route | Chế độ build | Vai trò |
|---|---|---|
| `/` (`frontend/src/app/page.tsx`) | Static (`○`) | Màn hình chính gồm: Banner miễn trừ & trạng thái API, Banner cảnh báo khẩn cấp ưu tiên, Giới thiệu 4 bước (`OnboardingCard`), Luồng chọn nhanh 4 ca dự phòng (`POST /triage/start`), Kết quả phân luồng + Timeline tái đánh giá + SBAR + Chia sẻ 24h, Khung hội thoại mô phỏng 5 lượt (`ChatFrame`), và Lịch sử đợt (`History`). |
| `/share/[token]` (`frontend/src/app/share/[token]/page.tsx`) | Dynamic (`ƒ`) | Trang xem bản chia sẻ đợt bệnh mô phỏng. Gọi `GET /share/{token}` với `cache: "no-store"`, **không prefetch**, che token trên màn hình (`maskSharePath`), xóa sạch dữ liệu cũ khi nhận HTTP `410` và hiện đúng thông báo *"Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410)."* |

### Danh sách module trong `frontend/src/`
- `types/triage.ts`: Kiểu TypeScript strict đồng bộ 10 endpoint `main` và đề xuất 4 stage (`questioning`, `classified`, `emergency`, `unavailable`) của P1/P3; giữ `level` ở tầng API (ánh xạ `care_level` ở DB).
- `services/api.ts`: Lớp gọi API đọc `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:8000`, không thêm `/api`), phân loại lỗi `404/409/410/422/503/network` bằng `ApiClientError`, xử lý `DELETE /shares/{key}` HTTP `204` không gọi `res.json()`, không tự retry thao tác ghi, che token bằng `maskSharePath`.
- `services/fixtures.ts`: Hồ sơ demo `Nguyễn Văn An (Hồ sơ Demo)` khớp `db/seed.sql`, 6 kịch bản hội thoại mô phỏng (`cold_mild`, `cough_pharmacy`, `fever_overlap_dengue`, `chest_pain_alert`, `max_turns_unclear`, `service_unavailable`) đồng bộ `data/knowledge/conditions.json` và `red_flags.json`, luôn đóng dấu `isFixture: true` và giữ `otc_group_ids: []`.
- `components/StatusViews.tsx`: `DisclaimerBanner` (thanh miễn trừ + nhãn `DEMO • Dữ liệu giả lập` + badge kết nối API + lưu ý khẩn cấp luôn hiển thị), `SimulationBadge`, `LoadingState`, `EmptyState`, `ErrorState`.
- `components/OnboardingCard.tsx`: Trình bày 4 bước khép kín, thông tin hồ sơ giả cố định, checkbox xác nhận điều hướng bàn phím (`Tab` / `Space` / `Enter`), thu gọn sau xác nhận và giữ nút xem lại.
- `components/EmergencyBanner.tsx`: Banner cảnh báo đỏ toàn chiều ngang (`role="alert"`, `aria-live="assertive"`, `tabIndex={-1}`), **tự nhận tiêu điểm** ngay khi phát hiện `emergency`, dừng toàn bộ câu hỏi tiếp theo, hiện mã cờ đỏ (VD: `RF_CHEST_PAIN_CARDIAC`), **không chờ** `GET /providers` tải xong, không tự chọn số cấp cứu theo ngôn ngữ giao diện.
- `components/CareLevelCard.tsx`: 4 thẻ phân luồng có **nhãn chữ + biểu tượng SVG + màu riêng** (`self_care` emerald-700, `pharmacist` amber-800, `doctor` orange-800, `emergency` red-700); lọc cơ sở `pharmacy` / `clinic`+`hospital` từ `GET /providers` ở trạng thái độc lập không chặn thẻ chính; không hiển thị danh mục thuốc OTC.
- `components/Observations.tsx`: Hiển thị ký hiệu + chữ + màu phân biệt `✓ Có` (`present`), `✕ Không` (`absent`), `? Chưa rõ` (`unknown`).
- `components/ChatFrame.tsx`: Hội thoại mô phỏng 4 stage, lựa chọn nhanh `Có / Không / Chưa rõ`, nút thử cờ đỏ giữa phiên, thanh tiến độ `Lượt hỏi X / 5` (chạm giới hạn 5 lượt thiếu dữ kiện sẽ nâng lên `doctor`), trạng thái `unavailable` màu trung tính xóa sạch kết quả cũ, nút đồng bộ ca vào `POST /triage/start` khi API online, và khóa ô nhập tự do.
- `components/EpisodeTimeline.tsx`: Timeline theo `seq` tăng dần trong cùng `episode_id` (đối chiếu `episode_id` không đổi và `seq` tăng trước khi nối), `SbarCard` (`S/B/A/R`, tự ngắt dòng `break-words`), nút `Chưa đỡ · Tái đánh giá` + `Chưa đỡ + Cờ đỏ mô phỏng` (ẩn khi `emergency`), **khóa nút `Đã đỡ`** (vì API hiện luôn ghi `improved=false`), và `Mô phỏng bác sĩ tiếp nhận` (xử lý `200`/`404`/`409`).
- `components/SharePanel.tsx`: Giải thích phạm vi 24 giờ và cảnh báo mất `link.id` khi tải lại trang; nút đọc thử không prefetch, mở trang `/share/[token]` bằng thẻ `<a>` thường, mở JSON cổng API, thu hồi (`DELETE 204`) và nút kiểm tra lại link vừa thu hồi để xác minh HTTP `410`.
- `components/History.tsx`: Đọc `GET /episodes` (`cache: "no-store"`, `AbortController`), đủ 4 trạng thái `loading` / `empty` / `error` (có nút `Thử lại`) / `ok`; chỉ hiển thị `episode_id.slice(0, 8)`, `session_count` và `latest_level` (hoặc `"Chưa có đánh giá"` khi `null`), không tự bịa ngày khám hay bác sĩ.

---

## 2. Đối chiếu Endpoint: API thật vs Fixture mô phỏng

| Nhóm / Endpoint | Trạng thái trên UI | Ghi chú / Phụ thuộc |
|---|---|---|
| `GET /health` | **API thật** | Cập nhật badge `Đã kết nối` / `Mất kết nối` ở đầu trang |
| `GET /knowledge/summary` | **Có hàm gọi API** | Chưa bắt buộc hiển thị trên trang chủ demo |
| `GET /providers` | **API thật** (fallback fixture khi lỗi) | Tải độc lập cho `pharmacist`/`doctor`, không chặn `emergency` |
| `GET /episodes` | **API thật** | Hiển thị tại `History.tsx` (thứ tự UUID) |
| `POST /triage/start` | **API thật** | 4 nút chọn nhanh dự phòng & nút đồng bộ từ hội thoại |
| `POST /triage/{eid}/reassess` | **API thật** | Chỉ dùng cho `"Chưa đỡ"` (`improved=false`), không gọi cho `"Đã đỡ"` |
| `POST /episodes/{eid}/review` | **API thật** | Mô phỏng tiếp nhận (`demo_received`), xử lý `404`/`409` |
| `POST /episodes/{eid}/shares` | **API thật** | Tạo link 24h; token bị che trên màn hình |
| `DELETE /shares/{key}` | **API thật** | Thu hồi bằng `id`, xử lý HTTP `204` không gọi `json()` |
| `GET /share/{token}` | **API thật** | Đọc thử ở `SharePanel` và trang `/share/[token]`, xử lý HTTP `410` |
| `POST /triage/message` (4 stage) | **Fixture mô phỏng cục bộ** | Đang chờ P3 mở route trên `main` (theo dõi Issue #13) |
| `reassess` với `improved=true` (“Đã đỡ”) | **Đã khóa nút trên UI** | Chờ P3 chốt & merge hợp đồng #14 |
| `GET /episodes/{eid}` | **Chưa có trên `main`** | Timeline hiện tích lũy các phiên theo `seq` trong bộ nhớ trình duyệt |
| `GET /episodes/{eid}/shares` | **Chưa có trên `main`** | Tải lại trang làm mất `link.id` thu hồi trong RAM (đã cảnh báo trên UI) |
| `GET /me`, `GET/PUT /health-profile` | **Fixture cố định** | Dùng hồ sơ `Nguyễn Văn An (Hồ sơ Demo)` từ `seed.sql` |
| QR, PDF, bảng duyệt `/doctor` | **Chưa làm (ngoài phạm vi P0)** | Chỉ triển khai sau khi xong luồng chính & có API/phân quyền |

---

## 3. Biên bản Kiểm thử Trình duyệt Thực tế (D4-FE-001)

- **Môi trường kiểm thử:** Next.js 16.5.3 production (`pnpm --dir frontend start --port 3000`) kết nối FastAPI (`uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --no-access-log`) dùng SQLite tạm ngoài repo (`scratch/medipath-e2e.db`). Toàn bộ token chia sẻ đã được che thành `<redacted>`.
- **Kiểm tra tĩnh / build / unit:**
  - `pnpm --dir frontend install --frozen-lockfile` → Đạt (48 packages, không sửa `pnpm-lock.yaml`).
  - `pnpm --dir frontend build` → Đạt (exit 0; routes `/`, `/_not-found`, `/share/[token]`).
  - `uv run --project backend --python 3.12 --frozen python -m pytest -q backend/tests ai/tests scripts/test_tasks.py` → 33 passed, 1 warning.
  - `uv run --project backend --python 3.12 --frozen python -m scripts.check` → 10 paths.

| Hạng mục | Kịch bản kiểm tra | Kết quả thực tế quan sát được | Trạng thái |
|---|---|---|---|
| Desktop `1280×800` | Tải `http://localhost:3000/`, kiểm tra disclaimer, badge, tràn ngang | HTTP `200`, đủ câu miễn trừ + `DEMO • Dữ liệu giả lập` + `API mô phỏng: Đã kết nối`; `scrollWidth` `1264.8px <= 1280px` | **ĐẠT** |
| Bàn phím & Onboarding | `Tab` → `Space` tích checkbox → kích hoạt bắt đầu | Thu gọn thành thanh `Hồ sơ demo: Nguyễn Văn An (Hồ sơ Demo) · Đã xác nhận chế độ mô phỏng` | **ĐẠT** |
| Demo 1 (`TC01`/`TC02`) | Bấm `Tự chăm sóc` | `ĐỢT 24f4bb46 · PHIÊN 1`, thẻ `Tự chăm sóc`, đủ 3 nhãn `Có` (`demo_a`), `Không` (`demo_b`), `Chưa rõ` (`demo_c`) | **ĐẠT** |
| Demo 2 (`TC04`) | Bấm `Cấp cứu` | `ĐỢT fb20a09d · PHIÊN 1`, banner đỏ `role="alert"` toàn chiều rộng có `RF_CHEST_PAIN_CARDIAC`, **focus tự động chuyển vào banner**, nút `Chưa đỡ · Tái đánh giá` bị ẩn | **ĐẠT** |
| Demo 3 (`TC01→TC05→TC06`) | `Tự chăm sóc` → `Chưa đỡ` → `Mô phỏng bác sĩ tiếp nhận` → tạo link → đọc thử → thu hồi → đọc lại | Giữ nguyên `ĐỢT 39619ae5`, `PHIÊN 2`, `P1: Tự chăm sóc → P2: Gặp bác sĩ`, hiện `SBAR` (`S/B/A/R`), nút `Đã đỡ` bị khóa; `demo_received`; link được che (`***`); đọc thử trả `2 phiên · synthetic=true`; sau thu hồi kiểm tra lại trả **`HTTP 410 Gone`**, xóa dữ liệu cũ và hiện đúng *"Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410)."* | **ĐẠT** |
| Hội thoại fixture & `unavailable` | Chọn `Sốt cao giao thoa cúm / nghi sốt xuất huyết` → `? Chưa rõ` → chọn `Lỗi / Unavailable` | Tiến độ `1/5 → 2/5`; khi chọn `unavailable`, thẻ kết quả cũ bị xóa và hiện khung trung tính *"Chưa thể phân luồng (stage: unavailable)"* | **ĐẠT** |
| Mobile `360×800` & tải lại trang | Resize `360×800`, reload `http://localhost:3000/` | Không tràn ngang (`344.8px <= 360px`); `GET /episodes` tải đủ 3 đợt (`24f4bb46` 1 phiên, `39619ae5` 2 phiên, `fb20a09d` 1 phiên); `0` console error | **ĐẠT** |
| Mất kết nối API (Offline) | Tắt FastAPI cổng `8000`, reload và bấm `Tự chăm sóc` | Badge đổi sang `API mô phỏng: Mất kết nối (chỉ dùng fixture cục bộ)`; `History` hiện `"Không thể tải lịch sử đợt"` + nút `"Thử lại"`; bấm `Tự chăm sóc` không crash, không hiện thẻ xanh giả, hiện alert hướng dẫn kiểm tra lịch sử + 2 nút `Kiểm tra lại /health` & `Kiểm tra lịch sử đợt (GET /episodes)`; `0` console error | **ĐẠT** |

**Ghi chú nhỏ đã quan sát thực tế:**
- Khi gọi `DELETE /shares/{id}`, công cụ log request trình duyệt ghi `net::ERR_ABORTED` do luồng kiểm thử sau đó hủy đọc, nhưng backend **đã thu hồi thành công** vì lần `GET /share/<redacted>` ngay sau đó trả đúng `HTTP 410 Gone`.
- Ở viewport `360px`, placeholder của ô `<input disabled>` một dòng bị cắt tự nhiên ở mép phải (không gây tràn ngang trang).
- Chưa chạy kiểm thử tương tác chống bấm lặp bằng Playwright tốc độ cao (logic khóa đã có sẵn bằng `inFlightRef` + `disabled={busy}` ở mọi nút ghi).

---

## 4. Dàn ý Slide & Kịch bản Video Dự phòng 3 phút (khớp `docs/submission.md`)

> **Trạng thái tệp nộp:** Đã hoàn thiện dàn ý slide, kịch bản thao tác chi tiết và đã kiểm chứng live toàn bộ luồng trên trình duyệt. **Chưa tự quay file video MP4 hay thu âm thanh** — nhóm dùng kịch bản dưới đây để quay màn hình nhanh trước giờ nộp (che token trong mọi khung hình).

### Dàn ý 6 Slide gợi ý
1. **Bài toán & Giới hạn bản thử:** Quá tải tiếp nhận tuyến cơ sở; mục tiêu phân luồng 4 mức của MediPath; vai trò 3 thành viên (P1 AI, P2 FE, P3 BE); lưu ý chỉ dùng dữ liệu giả.
2. **Kiến trúc & An toàn y khoa:** Next.js 16 + FastAPI + PostgreSQL 17/SQLite; quy tắc kiểm tra cờ đỏ độc lập trước mô hình; không tư vấn OTC/kháng sinh; khóa nhập tự do.
3. **Demo 1 & 2 — Ca nhẹ & Cờ đỏ cấp cứu:** `self_care` (`Có / Không / Chưa rõ`) và `emergency` (`RF_CHEST_PAIN_CARDIAC`, banner đỏ tự focus, dừng hỏi).
4. **Demo 3 — Tái đánh giá cùng đợt, SBAR & Chia sẻ 24h:** Giữ nguyên `episode_id`, `seq 1 → 2`, `doctor`, `SBAR`, `demo_received`, thu hồi link trả `HTTP 410`.
5. **Hội thoại mô phỏng & Xử lý lỗi an toàn:** 4 stage (`questioning`, `classified`, `emergency`, `unavailable`), giới hạn 5 lượt, mất mạng không tạo thẻ xanh giả.
6. **Kết quả kiểm thử & Hướng phát triển:** Tổng hợp số test (P1: 18 kịch bản AI, P2: build + kiểm thử trình duyệt 360px/1280px/offline, P3: PostgreSQL 14 bảng & OpenAPI 10 paths), danh sách giới hạn và bước tiếp theo sau thẩm định lâm sàng.

### Kịch bản thao tác video 3 phút
| Thời gian | Thao tác trực tiếp trên `http://localhost:3000` | Điểm nhấn cần quay / lời thoại |
|---|---|---|
| **0:00–0:20** | Mở trang chủ, lia qua banner miễn trừ & nhãn `DEMO • Dữ liệu giả lập`, bấm tích xác nhận onboarding | Nêu vấn đề, 3 vai trò và nhấn mạnh bản mô phỏng không thay thế bác sĩ |
| **0:20–0:50** | Bấm **Tự chăm sóc** | Chỉ rõ `PHIÊN 1`, thẻ `Tự chăm sóc`, 3 nhãn `Có / Không / Chưa rõ` |
| **0:50–1:20** | Bấm **Cấp cứu** | Chỉ banner đỏ toàn màn hình, mã `RF_CHEST_PAIN_CARDIAC`, focus vào cảnh báo và ẩn nút `Chưa đỡ` |
| **1:20–2:10** | Bấm **Tự chăm sóc** (nhớ mã đợt) → bấm **Chưa đỡ · Tái đánh giá** | Nhấn mạnh mã đợt giữ nguyên, `seq` tăng lên 2, timeline `P1 → P2: Gặp bác sĩ`, phiếu `SBAR`, nút `Đã đỡ` đang khóa an toàn |
| **2:10–2:35** | Bấm **Mô phỏng bác sĩ tiếp nhận** → **Tạo link 24 giờ** → **Đọc thử** → **Thu hồi** → **Kiểm tra lại (410)** | Chứng minh `demo_received`, bản chia sẻ 2 phiên `synthetic=true` và `HTTP 410` (che token khi quay!) |
| **2:35–3:00** | Cuộn xuống **Lịch sử đợt mô phỏng** & khung **Hội thoại fixture (`unavailable`)**, kết bằng slide kết quả test | Nêu rõ phần gọi API thật vs fixture, giới hạn chưa thẩm định lâm sàng và bước tiếp theo |
