## Nguồn tham khảo
- [OpenAI Agents SDK — mẫu hướng dẫn cho coding agent](https://github.com/openai/openai-agents-python/blob/main/AGENTS.md)
- [GitHub Flow — nhánh và pull request](https://docs.github.com/en/get-started/using-github/github-flow)
- [Next.js — biến môi trường](https://nextjs.org/docs/pages/guides/environment-variables)
- [WHO — quản trị rủi ro AI trong y tế](https://www.who.int/news/item/18-01-2024-who-releases-ai-ethics-and-governance-guidance-for-large-multi-modal-models)
- [CDC — sử dụng kháng sinh](https://www.cdc.gov/antibiotic-use/about/)

Nhóm tự đề xuất quy tắc bốn màu, giới hạn tư vấn thuốc và cách chia việc. Các nguồn trên không xác nhận tính an toàn lâm sàng của sản phẩm.

## 1. Dùng tài liệu nào khi các bản khác nhau?

| Cần quyết định | Ưu tiên đọc | Phạm vi |
|---|---|---|
| Stack và cách làm việc | [AGENTS.md](../AGENTS.md), [START_HERE.md](../START_HERE.md) | Quy tắc hiện hành của MediPath |
| Việc tiếp theo | [TASKS.md](../TASKS.md), [HANDOFF.md](../HANDOFF.md) | Chủ trì, điều kiện bàn giao |
| Endpoint, kiểu dữ liệu thực tế | [OpenAPI](openapi.json), [FastAPI](../backend/app/main.py) và [test](../backend/tests/test_flow.py) | Đầu ra dict cần đối chiếu code và test |
| Thiết kế dữ liệu | [Schema](../db/schema.sql) và [seed](../db/seed.sql) | PostgreSQL là chuẩn, SQLite chỉ xấp xỉ |
| Nghiệp vụ gốc | [AI](reference/ai-triage-spec.md), [API](reference/api-contract.md), [UI](reference/ui-screens.md), [TC](reference/test-cases.md) | Đối chiếu mục tiêu ban đầu. Không dùng để thay chỉ dẫn của repo hiện tại |

## 2. Cách sử dụng các nguồn bên ngoài

Tài liệu OpenAI gợi ý cách tổ chức hướng dẫn cho coding agent. GitHub Flow hỗ trợ quy trình nhánh và review. Tài liệu Next.js là nguồn đối chiếu biến môi trường, chú ý đường dẫn hướng dẫn ở trên thuộc Pages Router, trong khi repo dùng App Router. WHO và CDC được dẫn cho bối cảnh quản trị rủi ro và giới hạn tư vấn. Không nguồn nào xác nhận độ nhạy của năm nhóm cảnh báo trong demo.

## 3. Mẫu ghi nguồn cho bản tri thức tương lai

Mỗi quy tắc cần mã, phiên bản, cơ quan phát hành, tài liệu và mục cụ thể, ngày truy cập, phạm vi dân số, khu vực áp dụng, người thẩm định, ngày xem lại và ca kiểm thử liên quan. Ví dụ dưới đây là mẫu thiết kế metadata, chưa được hàm load() sử dụng.

```json
{
  "rule_id": "EXAMPLE_ONLY",
  "version": "draft",
  "source_url": null,
  "section": null,
  "region": null,
  "review_status": "unreviewed",
  "reviewed_by": null,
  "reviewed_at": null,
  "test_ids": []
}
```

Không gắn nhãn đã duyệt nếu còn thiếu nguồn hoặc xác nhận. Không sao chép trạng thái phê duyệt giả lập từ seed sang dữ liệu thực.
