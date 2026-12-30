# Đặc tả Giao diện & Trải nghiệm (`docs/ui-screens.md`)

Thiết kế giao diện tối giản, mobile-first, màu sắc rõ ràng theo mức độ y khoa để người bệnh dễ thao tác.

## Quy ước màu sắc 4 mức phân luồng
- `self_care`: Xanh lá (`emerald-600`) — Tự chăm sóc tại nhà
- `pharmacist`: Vàng hổ phách (`amber-600`) — Cần tư vấn dược sĩ / OTC
- `doctor`: Cam (`orange-600`) — Cần gặp bác sĩ sớm
- `emergency`: Đỏ cảnh báo (`red-600`, full-width banner) — Cần cấp cứu ngay

---

## Danh sách 6 Màn hình MVP

| # | Route | Tên màn hình | Thành phần bắt buộc | Trạng thái đặc biệt cần xử lý |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `/` | **Onboarding & Disclaimer** | Giới thiệu 4 bước, hộp cam kết miễn trừ trách nhiệm y khoa, nút chọn nhanh tài khoản Demo (An / Bình) để vào app ngay. | Chặn nút "Bắt đầu sàng lọc" nếu chưa tích ô xác nhận đã hiểu miễn trừ trách nhiệm. |
| 2 | `/profile` | **Hồ sơ sức khỏe nền** | Form chọn nhanh bệnh nền, dị ứng thuốc (tag chips), thuốc đang dùng, cờ mang thai. | Hiện badge cảnh báo đỏ nếu người dùng có dị ứng thuốc hoặc đang mang thai. |
| 3 | `/triage` | **Chat Sàng lọc & Thẻ phân luồng** | Thanh disclaimer cố định trên cùng; khung chat + nút chọn nhanh câu trả lời gợi ý (`follow_up_questions`); **Result Card** hiển thị 1 trong 4 màu, bệnh nghi ngờ, nhóm OTC an toàn (hoặc danh sách nhà thuốc/bác sĩ). | Khi `care_level = emergency`: khóa ô nhập chat, hiện banner đỏ lớn + nút gọi 115 + danh sách bệnh viện có `has_emergency = true`. |
| 4 | `/episodes/[id]` | **Theo dõi diễn tiến & Tái đánh giá** | Timeline triệu chứng + đánh giá AI + thuốc OTC đã gợi ý; 2 nút lớn **"Đã thuyên giảm"** và **"Chưa đỡ / Nặng hơn"**; form nhập triệu chứng mới khi bấm Chưa đỡ. | Khi tái đánh giá nâng mức lên `doctor`, tự động hiển thị thẻ **Phiếu tóm tắt SBAR chuyển bác sĩ**. |
| 5 | `/records` & `/share/[token]` | **Hồ sơ sức khỏe & Trang Chia sẻ** | Danh sách các đợt bệnh lọc theo trạng thái; nút **"Tạo link / QR chia sẻ (24h)"** + nút **"In / Xuất PDF"**; trang `/share/[token]` chỉ đọc, trình bày gọn cho bác sĩ đọc trong 30 giây. | Trang `/share/[token]` hiển thị thông báo rõ ràng khi link đã hết hạn hoặc bị người bệnh thu hồi (`revoked_at`). |
| 6 | `/doctor` | **Bảng duyệt ca cho Bác sĩ (Demo)** | Danh sách ca `pending` sắp xếp theo mức độ nguy cơ; xem phiếu SBAR + snapshot hồ sơ nền; form chọn `decision` (`agree_ai` / `upgrade_risk` / `downgrade_risk`) + ghi chú gửi lại bệnh nhân. | Trạng thái rỗng ("Chưa có hồ sơ nào chờ duyệt") và trạng thái loading khi lưu phản hồi. |
