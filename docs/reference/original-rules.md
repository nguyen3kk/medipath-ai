# AGENTS.md — Quy tắc Vibe Coding cho MediPath AI

> Tài liệu này là **nguồn chân lý duy nhất (Single Source of Truth)** cho mọi AI Coding Agent (Antigravity, Cursor, Copilot, Claude Code) làm việc trên repository `medipath-ai`. Đọc kỹ trước khi tạo hoặc sửa bất kỳ file code nào.

---

## 1. Tổng quan Dự án
- **Tên dự án:** MediPath AI — Hệ thống AI Agent hỗ trợ sàng lọc sơ bộ và phân luồng y tế địa phương.
- **Mục tiêu MVP:** Giải quyết 4 luồng cốt lõi:
  1. Hội thoại sàng lọc & phân biệt bệnh trùng triệu chứng / biến thể (VD: cảm lạnh vs cúm mùa vs sốt xuất huyết).
  2. Phân luồng 4 mức độ chăm sóc (`self_care`, `pharmacist`, `doctor`, `emergency`).
  3. Theo dõi diễn tiến & tái đánh giá sau dùng thuốc OTC (tự động nâng mức ưu tiên chuyển bác sĩ nếu không đỡ).
  4. Lưu trữ hồ sơ sức khỏe theo đợt bệnh (`episodes`) và chia sẻ an toàn qua link/QR tạm thời (`record_shares`).

---

## 2. Tech Stack Đã Khóa (KHÔNG tự ý đổi stack)
- **Framework Fullstack:** Next.js 15 (App Router) + TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS + shadcn/ui + Lucide React
- **Validation:** Zod (dùng chung cho API request, AI Structured Output và JSONB schema)
- **Database & Auth:** Supabase (PostgreSQL + Supabase Auth)
- **AI Model:** Gemini API (`@google/genai`, ưu tiên `gemini-2.5-flash` cho hội thoại nhanh với `responseSchema` bắt buộc JSON)
- **Kiểm thử:** Vitest (unit test cho Red Flag Engine & API logic)

*(Lưu ý: Nếu nhóm đổi sang tách Python FastAPI cho backend, chỉ sửa mục này trước khi chạy agent.)*

---

## 3. Cấu trúc Thư mục & Phân quyền Thành viên

```text
medipath-ai/
├── AGENTS.md                     # File quy tắc này
├── db/
│   ├── schema.sql                # Schema PostgreSQL chuẩn duy nhất
│   └── seed.sql                  # Dữ liệu mẫu (bệnh nhân giả lập, nhà thuốc, bác sĩ)
├── data/
│   └── knowledge/
│       ├── conditions.json       # Danh mục bệnh lý & ma trận phân biệt biến thể
│       ├── red_flags.json        # Luật cứng bắt dấu hiệu cấp cứu (KHÔNG qua LLM)
│       └── otc_groups.json       # Nhóm thuốc OTC an toàn & chống chỉ định
├── docs/
│   ├── ai-triage-spec.md         # System Prompt, State Machine, Structured Output, SBAR
│   ├── api-contract.md           # REST API Contract (Request/Response JSON)
│   ├── ui-screens.md             # Đặc tả 6 màn hình giao diện & trạng thái UI
│   └── test-cases.md             # Kịch bản kiểm thử y khoa TC01–TC06
├── src/
│   ├── lib/ai/                   # [Người 1 - AI & Safety Lead] Rule engine, Gemini client, prompts
│   ├── app/(web)/ & components/  # [Người 2 - Frontend & UX Lead] Màn hình & UI Components
│   └── app/api/ & lib/db/        # [Người 3 - Backend & Data Lead] API Routes, Supabase, Export
└── .env.example
```

### Quy tắc chia nhánh Git
- Không push trực tiếp vào `main`.
- Nhánh mặc định theo vai trò: `feat/ai-agent` (Người 1), `feat/frontend-ui` (Người 2), `feat/backend-data` (Người 3).
- Chỉ sửa code trong thư mục thuộc vai trò của mình; nếu cần đổi kiểu dữ liệu chung, phải cập nhật `docs/api-contract.md` và `db/schema.sql` trước.

---

## 4. Nguyên tắc An toàn Y khoa Bắt buộc (KHÔNG ĐƯỢC VI PHẠM)
1. **Không chẩn đoán khẳng định & không kê đơn:** Mọi câu trả lời cho bệnh nhân phải dùng ngôn ngữ định hướng ("có thể liên quan đến...", "gợi ý nhóm thuốc không kê đơn..."), tuyệt đối **cấm gợi ý kháng sinh hoặc thuốc kê đơn**.
2. **Luôn kiểm tra Red Flag bằng luật cứng trước LLM:** Mọi tin nhắn bệnh nhân gửi lên bắt buộc đi qua `checkRedFlagsDeterministic()` (đọc từ `data/knowledge/red_flags.json`) **trước** khi gọi Gemini. Nếu khớp cờ đỏ -> cắt ngang hội thoại, trả về `care_level: "emergency"` ngay lập tức.
3. **Chặn thuốc OTC nguy hiểm theo bệnh cảnh & hồ sơ nền:**
   - Phải đối chiếu `health_profiles` (`allergies`, `is_pregnant`, `chronic_conditions`) trước khi trả về `otc_suggestions`.
   - Nếu đang nghi ngờ **sốt xuất huyết**, **cấm tuyệt đối** gợi ý nhóm NSAID (Ibuprofen, Aspirin) do nguy cơ xuất huyết.
4. **Bắt buộc lưu Snapshot:** Mỗi bản ghi `assessments` phải sao chép nguyên trạng `health_profiles` tại thời điểm đánh giá vào cột `health_profile_snapshot`.
5. **Miễn trừ trách nhiệm (Disclaimer):** Mọi màn hình chat và thẻ kết quả phải hiển thị rõ thông báo: *"MediPath AI chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ."*

---

## 5. Biến môi trường cần thiết (`.env.example`)
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GEMINI_API_KEY=
GEMINI_MODEL_FAST=gemini-2.5-flash
APP_BASE_URL=http://localhost:3000
```

---

## 6. Quy ước Coding & Kiểm thử cho Agent
- Mọi API route phải validate đầu vào bằng `Zod` và trả lỗi đúng format chuẩn trong `docs/api-contract.md`.
- Không hardcode danh sách bệnh, cờ đỏ hay nhà thuốc trong file `.ts`; luôn đọc từ `data/knowledge/*.json` hoặc bảng DB.
- Không nhập dữ liệu thật của bệnh nhân (CCCD, SĐT thật) vào seed/test; chỉ dùng dữ liệu giả lập (synthetic data).
- Sau khi hoàn thành bất kỳ thay đổi nào trong `src/lib/ai/`, bắt buộc chạy test kiểm chứng tối thiểu 6 ca `TC01–TC06` trong `docs/test-cases.md`.
