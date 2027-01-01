# Đặc tả giao diện, đối chiếu tài liệu repo và biên bản kiểm thử — MediPath (`docs/ui-screens.md`)

**Người phụ trách:** P2 (Frontend & UX) — nhánh `feat/frontend-ui` · PR [#9](https://github.com/nguyen3kk/medipath-ai/pull/9)  
**Nguồn chuẩn trên GitHub:** [`AGENTS.md`](../AGENTS.md), [`START_HERE.md`](../START_HERE.md), [`TASKS.md`](../TASKS.md) (Sprint 4 ngày), [`api-contract.md`](api-contract.md) (P3 — PR [#16](https://github.com/nguyen3kk/medipath-ai/pull/16)), [`ai-triage-spec.md`](ai-triage-spec.md) (P1 — PR [#8](https://github.com/nguyen3kk/medipath-ai/pull/8)), [`test-cases.md`](test-cases.md), [`submission.md`](submission.md) và bản đối chiếu 6 màn hình MVP tại [`docs/reference/ui-screens.md`](reference/ui-screens.md).

> **Miễn trừ trách nhiệm cố định trên mọi màn hình:** *"MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ."* Toàn bộ giao diện hiện chỉ dùng dữ liệu mô phỏng (synthetic), khóa nhập tự do, không hiển thị danh mục thuốc OTC và không thay thế quyết định chuyên môn.

---

## 1. Đối chiếu Lịch 4 Ngày (`TASKS.md`) & 6 Màn hình MVP (`docs/reference/ui-screens.md`)

| Màn hình MVP (theo repo GitHub) | Mốc Sprint (`TASKS.md`) | Route thực tế | Trạng thái FE | Phụ thuộc API / Giới hạn hiện tại |
|---|---|---|---|---|
| **01. Onboarding & Disclaimer** | Ngày 1 | `/` (`OnboardingCard`, `DisclaimerBanner`) | **Hoàn tất (`REVIEW`)** | Dùng hồ sơ demo cố định `Nguyễn Văn An (Hồ sơ Demo)`; lưu ý khẩn cấp luôn hiển thị không bị che |
| **02. Hồ sơ sức khỏe nền** | Đối chiếu MVP | `/profile` | **Hoàn tất UI mô phỏng (`REVIEW`)** | Đóng dấu `Fixture cục bộ` vì chưa có `GET/PUT /health-profile`; tách bạch `Có / Không / Chưa rõ`, cảnh báo đỏ dị ứng/thai kỳ, bất biến `health_profile_snapshot` |
| **03. Chat sàng lọc & 4 thẻ phân luồng** | Ngày 1–2 | `/` (`ChatFrame`, `CareLevelCard`, `EmergencyBanner`, `Observations`) | **Hoàn tất & Tích hợp (`REVIEW`)** | Tự phát hiện `POST /triage/message` (PR #16 + #8) qua `/openapi.json`; fallback fixture rõ nhãn khi chạy với `main` (10 paths); ưu tiên `EmergencyBanner` nhận focus tức thì, tải độc lập cơ sở `has_emergency = true` mà không chặn cảnh báo; khóa mở đợt API mới khi đang có link chưa thu hồi |
| **04. Diễn tiến & Tái đánh giá** | Ngày 3 | `/episodes/[id]` & Timeline trên `/` | **Hoàn tất & Tích hợp (`REVIEW`)** | Khi backend hỗ trợ `Reassessment` (PR #16): mở nút `Đã đỡ` (`improved: true`), gửi `expected_seq` chặn lặp `409`, khôi phục timeline sau F5 qua `GET /episodes?include_details=true`. Khi chạy trên `main` cũ: tự khóa nút `Đã đỡ` |
| **05. Hồ sơ đợt & Chia sẻ 24h / 410** | Ngày 3 | `/records` & `/share/[token]` | **Hoàn tất & Tích hợp (`REVIEW`)** | Lọc theo mức độ, xem số link đang mở & thu hồi sau F5 (không trả token thô), `HTTP 410` xóa sạch dữ liệu cũ, **chế độ in `@media print`** sạch. Chưa làm mã QR riêng & xuất PDF server-side |
| **06. Bảng duyệt ca bác sĩ** | Đối chiếu MVP | `/doctor` | **Đã khóa cổng quyền an toàn (`REVIEW`)** | Chờ API xác thực `GET /me` và `GET /doctor-reviews`; không cho nhập `doctor_id` thủ công, không rò rỉ ca bệnh |
| **QA, Mobile & Tài liệu nộp bài** | Ngày 4 | `docs/ui-screens.md`, `HANDOFF.md`, `/slides.html` | **Hoàn tất (`REVIEW`)** | Đã kiểm thử live `main` (10 paths), tích hợp P1+P2+P3 & `integration/medipath-v5` (`697c359`, 11 paths) ở `1280×800` & `360×800`; đã dựng bộ slide 6 trang tại `frontend/public/slides.html`. **Chưa tự quay file video MP4 / âm thanh** |

---

## 2. Kiến trúc Module trong `frontend/src/`

- **`types/triage.ts`**: Hợp đồng TypeScript strict đồng bộ cả 10 endpoint `main` lẫn 11 paths tích hợp PR #16 + #8 (`BackendCapabilities`, `MessageApiRequest`, `MessageApiReply`, `SendMessageResult`, `EpisodeHistoryEntry`, `EpisodeShareMeta`); đầy đủ nhãn tiếng Việt cho mọi mã triệu chứng P1.
- **`services/api.ts`**:
  - Đọc `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:8000`, không thêm `/api`).
  - `fetchBackendCapabilities()`: đọc `GET /openapi.json` (`cache: "no-store"`) để tự nhận diện `hasConversationApi`, `hasEnhancedReassess`, `hasEpisodeDetails` và `pathCount`.
  - `sendTriageMessage()`: gọi `POST /triage/message`, trả cấu trúc rõ cho `200` và `503 unavailable` (giữ `session_id` thử lại), phân loại lỗi `404/409/422/network`.
  - `reassessTriage()`: tự gửi `{ case, improved, expected_seq }` khi backend có `Reassessment`, hoặc chỉ gửi `{ case }` trên `main` cũ để tránh lỗi `422`.
  - `fetchEpisodes({ includeDetails })`: hỗ trợ `GET /episodes?include_details=true`.
  - `revokeEpisodeShare()`: xử lý `DELETE /shares/{key}` HTTP `204` không gọi `json()`.
  - `maskSharePath()`: che token trên mọi màn hình và không prefetch `GET /share/{token}`.
- **`services/fixtures.ts`**: Hồ sơ `Nguyễn Văn An (Hồ sơ Demo)` khớp `db/seed.sql`, 6 kịch bản hội thoại fixture (`cold_mild`, `cough_pharmacy`, `fever_overlap_dengue`, `chest_pain_alert`, `max_turns_unclear`, `service_unavailable`), luôn đóng dấu `isFixture: true` và giữ `otc_group_ids: []`. Kịch bản `fever_overlap_dengue` đã đồng bộ với P1 (`D4-AI-002` `51ee4e1`): trả lời `present`/`absent` cho `petechiae` phân luồng ngay sang `doctor` + `SBAR` ở lượt `2/5`, còn `unknown` đi đủ 5 lượt.
- **Components chính & Tài liệu trình bày:** `StatusViews.tsx` (kèm thanh điều hướng `/`, `/records`, `/profile`, `/doctor`, liên kết `Slide (6 trang) ↗` tới `/slides.html` & badge `GET /knowledge/summary`), `OnboardingCard.tsx`, `EmergencyBanner.tsx`, `CareLevelCard.tsx`, `Observations.tsx`, `ChatFrame.tsx`, `EpisodeTimeline.tsx` (kèm `SbarCard` + in tóm tắt), `SharePanel.tsx` (kèm danh sách `persistedShares` thu hồi sau F5), `History.tsx` và bộ slide trình bày độc lập [`frontend/public/slides.html`](../frontend/public/slides.html).
- **Print mode:** `globals.css` (`@media print` ẩn `.no-print`, giữ nguyên banner miễn trừ trách nhiệm & nhãn `DỮ LIỆU MÔ PHỎNG`).

---

## 3. Đối chiếu Endpoint: API thật vs Tự phát hiện PR #16 vs Fixture

| Nhóm / Endpoint | Chế độ `main` (10 paths) | Chế độ tích hợp PR #16 + #8 (11 paths) |
|---|---|---|
| `GET /health`, `/openapi.json`, `/knowledge/summary`, `/providers` | **API thật** | **API thật** (tự nhận diện 11 paths & badge kho tri thức) |
| `POST /triage/start` | **API thật** | **API thật** |
| `POST /triage/message` | **Tự fallback Fixture cục bộ** | **API thật** (hỏi đáp 5 lượt, `503` giữ phiên, `409` đóng phiên) |
| `POST /triage/{eid}/reassess` | **API thật** (chỉ `Chưa đỡ`, khóa `Đã đỡ`) | **API thật** (mở cả `Đã đỡ` `improved=true` + `expected_seq` chặn lặp `409`) |
| `GET /episodes` (`?include_details=true`) | **API thật** (tóm tắt cơ bản) | **API thật** (khôi phục `history` & `shares` sau F5) |
| `POST /episodes/{eid}/review` | **API thật** (`200/404/409`) | **API thật** (`200/404/409`, giữ mốc đầu tiên) |
| `POST /episodes/{eid}/shares`, `DELETE /shares/{key}`, `GET /share/{token}` | **API thật** (`204`, `410`) | **API thật** (`204`, `410`, thu hồi lại sau F5 qua `shares.id`) |
| `GET /me`, `GET/PUT /health-profile` | **Fixture tại `/profile`** | **Fixture tại `/profile`** |
| `GET /doctor-reviews`, `POST /doctor-reviews/{id}` | **Khóa cổng quyền `/doctor`** | **Khóa cổng quyền `/doctor`** |
| Mã QR riêng, xuất PDF server | **Chưa làm** | **Chưa làm** (dùng `window.print()` sạch trên `/episodes/[id]` & `/share/[token]`) |

---

## 4. Biên bản Kiểm thử Trình duyệt Thực tế

> Mọi token chia sẻ trong biên bản đều đã được che thành `<redacted>`.

### 4.1. Kiểm thử tích hợp 3 vai trò P1 + P2 + P3 (`D4-FE-002`)
- **Bản chạy:** Backend ghép tạm ngoài repo từ P3 `885dbd5` + P1 `96cf0f3` (`uvicorn` SQLite tạm cổng `8000`, 11 paths) + Frontend P2 `4ec9711` (`next start` cổng `3000`).
- **Kết quả quan sát thực tế (`0` lỗi console JS):**

| Hạng mục | Kịch bản thực thi | Kết quả quan sát | Trạng thái |
|---|---|---|---|
| Tự nhận diện API | Mở `http://localhost:3000/` ở `1280×800` | Badge `"API tích hợp: Đã kết nối (11 paths)"`, pill `"Kho mẫu: 5 bệnh · 5 cờ đỏ · 5 nhóm OTC tham khảo"`, đủ 4 nút điều hướng | **ĐẠT** |
| `POST /triage/message` (`handoff`, TC02) | Chọn `"Sốt cao giao thoa (handoff)"` → bấm `? Chưa rõ` 4 lần | `1/5 → 2/5 → 3/5 → 4/5 → 5/5`, chốt `classified: doctor` + `SBAR`, tự đồng bộ đợt `880bbf5e` (`A: f4a20c74`) lên Timeline | **ĐẠT** |
| `POST /triage/message` (`alert`, TC04) | Chọn `"Cảnh báo tim mạch (alert)"` | Banner đỏ `role="alert"` tự nhận focus, hiện `RF_CHEST_PAIN_CARDIAC`, đồng bộ đợt `b9c6b454` (`emergency`) | **ĐẠT** |
| `improved=true` & `false` (`expected_seq`) | Mở đợt `02b3f3f5` (`self_care`) → bấm `✓ Đã đỡ` → bấm `Chưa đỡ` | `PHIÊN 2`: giữ `self_care` + badge `"✓ Đã đỡ (giữ mức theo dõi)"`; `PHIÊN 3`: nâng lên `doctor` + `"Chưa đỡ (tái đánh giá)"` + `SBAR` | **ĐẠT** |
| Khôi phục & Thu hồi link sau F5 | Tạo link `f167630a` (đã che token) → **F5 reload** → vào `/episodes/02b3f3f5-...` → thu hồi | `History` hiện `02b3f3f5 · 3 phiên · 1 link mở`; trang chi tiết khôi phục đủ **3 phiên** từ DB + link `Đang hiệu lực` → thu hồi trả `HTTP 204`, đổi sang `"Đã thu hồi"` | **ĐẠT** |
| Màn hình `/records` | Kiểm tra thống kê & 5 nút lọc ở `1280×800` | Tổng 3 đợt, 3 bác sĩ/cấp cứu, 0 link mở (sau thu hồi); lọc đúng cho cả 5 nút | **ĐẠT** |
| Màn hình `/profile` | Kiểm tra cảnh báo & nút 3 trạng thái | Badge `Fixture cục bộ · Chờ PUT /health-profile`, hộp đỏ cảnh báo dị ứng Ibuprofen, 4 cụm nút `Có / Không / Chưa rõ` | **ĐẠT** |
| Màn hình `/doctor` | Kiểm tra cổng phân quyền | Badge `Đã khóa quyền`, `0` thẻ `<input>`, hiện `"Chưa có hồ sơ nào chờ duyệt"`, không lộ dữ liệu | **ĐẠT** |
| Mobile `360×800` | Kiểm tra tràn ngang trên `/`, `/records`, `/profile`, `/doctor` | Cả 4 trang đều rộng `345px <= 360px`, không tràn ngang, không lỗi console | **ĐẠT** |

### 4.2. Kiểm thử tương thích ngược với `main` 10 paths & Offline (`D4-FE-001`)
- **Desktop `1280×800` & Mobile `360×800`:** Không tràn ngang (`1264.8px <= 1280px`, `344.8px <= 360px`), `0` console error.
- **3 demo `main`:** `24f4bb46` (`Tự chăm sóc`, `Có/Không/Chưa rõ`); `fb20a09d` (`Cấp cứu`, banner đỏ tự focus, ẩn `Chưa đỡ`); `39619ae5` (`seq 1→2` `doctor` + `SBAR`, khóa nút `Đã đỡ`, `demo_received`, tạo link che token, đọc thử `2 phiên`, thu hồi → đọc lại trả **`HTTP 410 Gone`** và xóa dữ liệu cũ).
- **Fixture & Offline API:** TC02 `1/5 → 2/5`; `unavailable` xóa thẻ kết quả cũ hiện khung trung tính; khi tắt FastAPI cổng `8000`, badge chuyển `Mất kết nối`, `History` hiện lỗi + `Thử lại`, bấm `Tự chăm sóc` không crash và không hiện thẻ xanh giả.

**Ghi chú quan sát nhỏ:**
- Khi gọi `DELETE /shares/{id}` (`204 No Content`), công cụ log mạng trình duyệt ghi `net::ERR_ABORTED`, nhưng backend đã thu hồi thành công (xác nhận qua `HTTP 410` ở bản `main` và trạng thái `"Đã thu hồi"` ở bản tích hợp).
- Chưa đo tải đồng thời nhiều tab bằng Playwright tốc độ cao (đã có khóa `inFlightRef` + `expected_seq` `409` ở tầng API/UI).

### 4.3. Kiểm thử tích hợp nhánh `integration/medipath-v5` (`697c359`, `D4-FE-004`)
- **Bản chạy:** Backend trích xuất sạch ngoài repo từ `origin/integration/medipath-v5` (`697c359`, gồm P1 `51ee4e1` + P3 `bf343b6`, `uvicorn` SQLite tạm cổng `8000`, 11 paths) + Frontend `feat/frontend-ui` (`next start` cổng `3000`).
- **Kết quả quan sát thực tế (`0` lỗi console JS, `0` page error):**
  - **Live `D4-AI-002` + `D4-BE-002` (`bf343b6`) trên `/` (`1280×800`):** Bắt đầu `POST /triage/message` kịch bản `TC02 handoff` (phiên `b3f590c7`, `1/5`) → chọn `✓ Có (present)` → phân luồng ngay ở **`Lượt hỏi 2/5`** sang `Gặp bác sĩ (doctor)` (không hỏi lặp), hiện `Chấm xuất huyết dưới da · Có`, tạo đợt `73638361` với `SBAR.B` ghi rõ `body_ache, fever_high, headache, petechiae` (`suspected_dengue_petechiae_present`). Tái đánh giá **`PHIÊN 2` (`Chưa đỡ`, `A: c947c940`)** và **`PHIÊN 3` (`✓ Đã đỡ`, `A: 6d466caf`)** đều giữ nguyên `Gặp bác sĩ (doctor)`, giữ `Chấm xuất huyết dưới da · Có` và `petechiae` trong `SBAR.B` (không bị ghi đè thành `demo_a/b/c`).
  - **Fixture cục bộ đồng bộ `D4-AI-002`:** Bật `Chuyển thử Fixture cục bộ` → chọn `Sốt cao giao thoa cúm / nghi sốt xuất huyết` → chọn `✓ Có (present)` → phân luồng ngay ở `Lượt hỏi 2/5` sang `Gặp bác sĩ (doctor)` kèm `Chấm xuất huyết dưới da · Có` và nhãn `Hội thoại Fixture mô phỏng`.
  - **Bộ slide 6 trang `http://localhost:3000/slides.html`:** Hiển thị đủ 6/6 slide, điều hướng bàn phím `ArrowRight` / `Home` hoạt động, banner miễn trừ trách nhiệm & nhãn `DEMO • Dữ liệu giả lập` hiện trên mọi slide, không tràn ngang ở cả **`1280×800`** (`1280px`) lẫn **`360×800`** (`344.8px`, cạnh phải phần tử hiển thị tối đa `328.8px <= 360px`).

---

## 5. Bộ Slide 6 Trang & Kịch bản Video Dự phòng 3 phút (khớp `docs/submission.md`)

> **Trạng thái tệp nộp:** Đã hoàn thiện bộ slide 6 trang tự chứa chạy trực tiếp tại [`frontend/public/slides.html`](../frontend/public/slides.html) (truy cập `/slides.html` khi chạy frontend, hỗ trợ điều hướng phím mũi tên và in PDF `@media print`), cùng kịch bản thao tác chi tiết và biên bản kiểm thử trình duyệt. **Chưa tự quay file video MP4 hay thu âm thanh.**

### Dàn ý 6 Slide
1. **Bài toán & Giới hạn bản thử:** Quá tải tiếp nhận tuyến cơ sở, 3 vai trò (P1 AI, P2 FE, P3 BE), chỉ dùng dữ liệu giả.
2. **Kiến trúc & An toàn y khoa:** Next.js 16 + FastAPI + PostgreSQL 17/SQLite; kiểm tra cờ đỏ độc lập trước mô hình; không tư vấn OTC/kháng sinh; khóa nhập tự do.
3. **Demo 1 & 2 — Ca nhẹ & Cờ đỏ cấp cứu:** `self_care` (`Có/Không/Chưa rõ`) và `emergency` (`RF_CHEST_PAIN_CARDIAC`, banner đỏ tự focus).
4. **Demo 3 — Hội thoại 5 lượt, Tái đánh giá & Chia sẻ 24h:** `POST /triage/message`, `Đã đỡ`/`Chưa đỡ` có `expected_seq`, `SBAR`, `demo_received`, khôi phục sau F5 & thu hồi trả `HTTP 410`.
5. **Hệ thống 6 màn hình MVP & Xử lý lỗi an toàn:** `/`, `/episodes/[id]`, `/records`, `/share/[token]`, `/profile` (fixture 3 trạng thái), `/doctor` (khóa quyền); `unavailable` & offline không tạo thẻ xanh giả.
6. **Kết quả kiểm thử & Hướng phát triển:** P1 (18 kịch bản AI), P2 (build 6 routes + QA live `main` & tích hợp P1+P2+P3 ở `1280×800`/`360×800`), P3 (PostgreSQL 14 bảng & OpenAPI 11 paths), giới hạn và bước sau thẩm định lâm sàng.

### Kịch bản thao tác video 3 phút
| Thời gian | Thao tác trên `http://localhost:3000` | Điểm nhấn |
|---|---|---|
| **0:00–0:20** | Trang `/`, chỉ banner miễn trừ, badge `11 paths`, tích xác nhận onboarding | Nêu vấn đề, 3 vai trò và phạm vi mô phỏng |
| **0:20–0:55** | Hội thoại `POST /triage/message`: chọn `handoff` → `? Chưa rõ` tới lượt 5 | Chứng minh giới hạn 5 lượt nâng lên `doctor` + `SBAR` |
| **0:55–1:20** | Chọn `alert` | Banner đỏ tự focus, `RF_CHEST_PAIN_CARDIAC`, dừng hỏi |
| **1:20–2:05** | Mở `Tự chăm sóc` → bấm `✓ Đã đỡ` → bấm `Chưa đỡ` | Giữ cùng mã đợt, `P1 self_care → P2 self_care (Đã đỡ) → P3 doctor (Chưa đỡ + SBAR)` |
| **2:05–2:35** | Tạo link 24h → **F5** → vào `/records` → `/episodes/[id]` → thu hồi (che token!) | Chứng minh khôi phục 3 phiên & thu hồi sau F5 / `HTTP 410` |
| **2:35–3:00** | Lướt `/profile` & `/doctor`, kết bằng slide số liệu kiểm thử | Tóm tắt phần API thật vs fixture và bước tiếp theo |
