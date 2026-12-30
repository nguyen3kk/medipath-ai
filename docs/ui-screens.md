# Đặc tả giao diện và trải nghiệm MediPath (`docs/ui-screens.md`)

**Người phụ trách** — Người 2 phát triển Next.js trong `frontend/src/`. Người 3 xác nhận dữ liệu theo [hợp đồng API](api-contract.md). Người 1 đối chiếu [mức phân luồng](ai-triage-spec.md).

## 1. Giao diện hiện tại

Duy nhất trang Next.js `/` có trong bản bàn giao. Tại `frontend/src/app/page.tsx`, người dùng chọn ca → đọc kết quả → tái đánh giá → mô phỏng tiếp nhận → tạo và thu hồi link. Trang JSON chia sẻ thuộc FastAPI cổng 8000. Đừng tạo đường dẫn Next.js trùng với địa chỉ API khi ghép link.

| Trạng thái | Thành phần và thao tác | Dữ liệu liên quan |
|---|---|---|
| Chưa chọn ca | Nhãn DEMO, cảnh báo, 4 nút, gợi ý bắt đầu | result bằng null |
| Đang xử lý | Hiện “Đang xử lý…”, khóa các nút thao tác | busy, vùng thông báo role=status |
| Có kết quả | Hiện 8 ký tự đầu mã đợt, số phiên và mức bằng chữ | Chỉ rút gọn UUID khi hiển thị |
| Quan sát | Component Observations hiển thị Có, Không, Chưa rõ | present, absent, unknown |
| Có SBAR | Hiện nội dung S/B/A/R và nút mô phỏng tiếp nhận | sbar khác null |
| Cấp cứu | Tiêu đề đỏ, ẩn “Chưa đỡ” | level bằng emergency |
| Link còn trong phiên | Mở JSON ở tab mới, thu hồi trước khi mở đợt mới | link.id khác link.path |
| Lỗi mạng | Hiện thông báo thất bại. Kiểm tra lịch sử trước khi lặp thao tác ghi | Chưa có UI phân loại lỗi chi tiết |

**Giới hạn hiện tại.** Tải lại trang làm mất link.id trong bộ nhớ nhưng không thu hồi link phía server. Liên kết còn hiệu lực có thể phản ánh các phiên mới. Khi demo, thu hồi trước khi rời trang.

## 2. Màu sắc và cách đọc kết quả dự kiến

Bản v5 đã phân màu cho bốn mức và có banner mô phỏng. Bảng dưới là quy ước thiết kế cho các thẻ MVP. Dùng nhãn và biểu tượng cùng màu, kiểm tra khả năng đọc ở nền sáng và chế độ tương phản cao.

| level | Nhãn | Màu dự kiến | Hành động chính |
|---|---|---|---|
| self_care | Tự chăm sóc | emerald-700 | Mở theo dõi ca mẫu |
| pharmacist | Gặp dược sĩ | amber-800 | Xem cơ sở mẫu loại pharmacy |
| doctor | Gặp bác sĩ | orange-800 | Xem phiếu bàn giao |
| emergency | Cấp cứu | red-700 | Ưu tiên cảnh báo toàn chiều ngang |

## 3. Đặc tả 6 màn hình MVP

### 01. Giới thiệu và xác nhận · `/`

- **Dữ liệu** gồm phiên bản nội dung, trạng thái đồng ý và hồ sơ giả đang được chọn. Hiện bản demo chỉ dùng một tài khoản cố định.
- **Luồng dự kiến** trình bày bốn bước, giới hạn sử dụng và lựa chọn hồ sơ. Nút bắt đầu chỉ mở khi đã xác nhận. Không che thông tin khẩn cấp sau hộp thoại.
- **Nghiệm thu** dùng phím Tab đi đến lựa chọn và xác nhận. Nếu không ghi được trạng thái, giữ lựa chọn và báo lỗi tại chỗ.

### 02. Hồ sơ sức khỏe · `/profile`

- **Thành phần** gồm bệnh nền, dị ứng, thuốc đang sử dụng, tình trạng thai kỳ và thời điểm cập nhật gần nhất. Dữ liệu từ hồ sơ giả đã được cấp quyền.
- **Ràng buộc** tách “Chưa rõ” khỏi “Không”. Không tự biến trường bỏ trống thành câu phủ định. Phải thống nhất kiểu dữ liệu với backend trước khi viết form.
- **Lưu** khóa nút khi đang gửi, giữ dữ liệu nhập khi lỗi. Sau khi lưu thành công chỉ dùng hồ sơ mới cho lượt tiếp theo. Không sửa snapshot trong lịch sử.

### 03. Hội thoại và thẻ kết quả · `/triage`

- **Đầu trang** hiển thị cố định “MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ.”
- **Nội dung** gồm tiến trình, câu hỏi hiện tại, lựa chọn “Chưa rõ”, thẻ kết quả và thông tin bàn giao. Khoá nhập tự do trong bản mô phỏng.
- **Ưu tiên** khi có cảnh báo thì đặt tiêu điểm vào banner, ngừng hỏi. Không chờ tải danh mục cơ sở. Không tự chọn số khẩn cấp theo ngôn ngữ giao diện.
- **Khi lỗi** không hiện kết quả cũ dưới câu mới. Nếu không xác định được mức, hiển thị trạng thái chưa có kết quả. Không mặc định chọn màu xanh.

### 04. Diễn tiến và tái đánh giá · `/episodes/[id]`

- **Timeline** sắp theo seq trong một đợt. Hiển thị mức cũ và mới, quan sát và SBAR nếu có. Không dùng thứ tự UUID để xác định ngày.
- **Chưa đỡ** gọi POST /triage/{eid}/reassess. Đối chiếu episode_id không đổi và seq tăng trước khi nối vào timeline.
- **Đã đỡ** là tính năng đề xuất. Không gọi reassess hiện tại vì endpoint đó luôn ghi improved bằng false.
- **Nghiệm thu** không tạo đợt mới khi đổi mức. Mất mạng sau gửi thì kiểm tra dữ liệu server trước khi cho gửi lại.

### 05. Danh sách đợt và trang chia sẻ · `/records`, `/share/[token]`

**Danh sách đợt bệnh** hiện đã có trên trang gốc, dùng GET /episodes. Mỗi dòng chỉ hiện mã đợt, session_count và latest_level. Không tạo ngày khám, bác sĩ hoặc trạng thái chưa có trong JSON. Phân biệt đang tải, mảng rỗng, thành công và lỗi có nút thử lại. Khi latest_level là null, ghi “Chưa có đánh giá”.

**Phụ thuộc tiếp theo** gồm API chi tiết đợt và liệt kê link còn hiệu lực. Giải thích phạm vi trước khi chia sẻ. Link có hạn 24 giờ và bao gồm các phiên được thêm sau đó. Khi thu hồi thành công, ẩn liên kết và mã QR. Trả 410 thì xóa dữ liệu cũ và hiển thị “Liên kết đã hết hạn hoặc đã bị thu hồi”. QR và xuất PDF chưa có.

### 06. Bảng duyệt ca · `/doctor`

- **Điều kiện** có phiên xác thực và quyền trên từng ca. Nút mô phỏng trên trang gốc không cấp quyền bác sĩ.
- **Màn hình** có hàng đợi pending, phiếu SBAR, snapshot tại thời điểm đánh giá và lịch sử phản hồi. Danh sách rỗng ghi “Chưa có hồ sơ nào chờ duyệt”.
- **Thao tác** giữ riêng đánh giá AI và quyết định chuyên môn. Không sửa assessment gốc. Nếu người khác đã xử lý, tải lại ca trước khi lưu.
- **Lỗi quyền** không hiển thị thoáng qua dữ liệu của ca trước. Không cho nhập doctor_id bằng tay.

## 4. Checklist nghiệm thu thủ công

1. Thử chiều rộng 360 px và 1280 px, kiểm tra nhãn dài, SBAR và nút thu hồi không tràn ngang.
2. Dùng bàn phím chọn ca, kiểm tra tiêu điểm và thông báo đang tải, lỗi, thành công.
3. Chạy luồng TC05 → TC06, mở lại URL sau khi thu hồi. Không chụp hoặc ghi token thật trong báo cáo.
4. Ghi màn hình, bước tái hiện và kết quả vào HANDOFF.md. Build thành công chưa chứng minh các bước thủ công đã qua.
