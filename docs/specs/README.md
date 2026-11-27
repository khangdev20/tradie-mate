# Feature Specifications (`docs/specs/`)

Thư mục này lưu trữ các bản **đặc tả tính năng (Feature Specs)** trước khi tiến hành thiết kế kiến trúc, viết ADR hay lập trình.

## Mục đích
- Làm rõ **bài toán, mục tiêu người dùng, yêu cầu chức năng & phi chức năng, edge cases và tiêu chí nghiệm thu (Acceptance Criteria)** trước khi bước vào giải pháp kỹ thuật.
- Đóng vai trò nguồn ngữ cảnh chuẩn (**Context Grounding**) cho cả con người và mọi AI coding agent.

## Quy ước đặt tên
```text
YYYY-MM-DD-<ten-tinh-nang>.md
```
Ví dụ: `2026-11-24-invoice-reminder-flow.md`

## Quy trình sử dụng
1. Tạo file spec trong `docs/specs/` trước khi thiết kế giải pháp cho tính năng mới.
2. Tham chiếu chéo các tài liệu hiện có nếu liên quan:
   - `docs/web_design_system_v2_spec.md` (Design System v2 cho `tradie-mate-web` & `packages/ui`)
   - `docs/implementation_breakdown/` (lộ trình triển khai các phase)
3. Khi bước sang giai đoạn thiết kế kiến trúc hoặc UI/UX, tạo ADR tương ứng trong `docs/decisions/` dựa trên `docs/decisions/0000-template.md` và liên kết tới file spec này.
