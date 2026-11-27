# Architecture & Accessibility Decision Records (`docs/decisions/`)

Thư mục này lưu trữ các bản ghi quyết định kiến trúc, thiết kế kỹ thuật và kiểm tra khả năng tiếp cận người dùng (**ADR + Human Accessibility Audit**).

## Mục đích
- Áp dụng **Pre-Decision Gate**: Ngăn agent hoặc lập trình viên viết code vội vàng trước khi có sự thống nhất về kiến trúc, trade-offs và trải nghiệm tiếp cận (Accessibility / A11y).
- Lưu lại lịch sử quyết định để các phiên làm việc sau luôn nhất quán với bối cảnh hệ thống.

## Quy ước đặt tên
- Template chuẩn: [`0000-template.md`](./0000-template.md)
- Các file quyết định:
  ```text
  YYYY-MM-DD-<ten-quyet-dinh>.md
  ```
  Ví dụ: `2026-11-24-accessible-job-filter-drawer.md`

## Vòng đời trạng thái (`STATUS`)
- `STATUS: PENDING_HUMAN_APPROVAL` — Bản đề xuất mới tạo; **bắt buộc dừng lại chờ con người duyệt**, tuyệt đối chưa viết code triển khai.
- `STATUS: APPROVED` — Đã được người dùng xác nhận duyệt; agent mới được phép triển khai code và kiểm chứng.
- `STATUS: REJECTED` — Phương án bị từ chối hoặc thay thế bởi quyết định khác (giữ lại làm lịch sử tham khảo).
