# ADR-XXXX: <Tên quyết định ngắn gọn, rõ ràng>

## Metadata
- **Ngày tạo:** YYYY-MM-DD
- **Trạng thái:** `STATUS: PENDING_HUMAN_APPROVAL` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `<tradie-mate-web | tradie-mate-app | tradie-mate-api | packages/ui | packages/domain>`
- **Spec liên quan:** `docs/specs/<file-spec-neu-co>.md` (hoặc `N/A`)

---

## 1. Context & Vấn đề cần giải quyết
- Mô tả bối cảnh hiện tại, yêu cầu nghiệp vụ hoặc vấn đề kỹ thuật/UI/UX phát sinh.
- Các ràng buộc hiện có (tuân thủ `docs/web_design_system_v2_spec.md`, kiến trúc API Fastify/Drizzle, mobile React Native, hiệu năng, bảo mật...).

---

## 2. Phương án đề xuất & Trade-offs
### Phương án A (Đề xuất): <Tên phương án>
- **Mô tả kỹ thuật:** Kiến trúc component, state, API contract, schema DB hoặc luồng tương tác dự kiến.
- **Ưu điểm:**
- **Nhược điểm / Trade-offs:**
- **Rủi ro & Cách giảm thiểu:**

### Phương án B (Thay thế đã cân nhắc): <Tên phương án>
- **Lý do không chọn:**

---

## 3. Pre-Decision Human Accessibility & UX Audit
> **Bắt buộc** hoàn thành đầy đủ với mọi thay đổi có giao diện hoặc tương tác người dùng (`tradie-mate-web`, `tradie-mate-app`, `packages/ui`).
> Nếu thay đổi thuần backend/hạ tầng không chạm giao diện người dùng, ghi rõ `N/A — Backend/Infra only` kèm lý do.

### 3.1. Semantics & Screen Reader
- **Cấu trúc thẻ HTML / ARIA roles** (hoặc React Native `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityHint`):
  - Dùng semantic elements (`<header>`, `<main>`, `<nav>`, `<button>`, `<section>`, `<label>`) thay cho `<div>`/`<span>` click được.
- **Thứ tự Heading:** Đảm bảo phân cấp tuần tự (`h1` -> `h2` -> `h3`), không nhảy cóc cấp độ.
- **Nhãn mô tả cho công nghệ hỗ trợ:** Mọi input, icon button, trạng thái động (`aria-live="polite" | "assertive"`), thông báo toast/loading đều có nhãn rõ ràng cho VoiceOver, TalkBack, NVDA.

### 3.2. Keyboard & Navigation
- **Thứ tự Tab focus:** Trình tự focus theo đúng luồng đọc/thao tác tự nhiên; hiển thị focus indicator rõ ràng (`:focus-visible`).
- **Xử lý Focus Trap & Overlay:** Modal/Dialog/Drawer/Dropdown phải giữ focus bên trong khi mở (focus trap), hỗ trợ đóng bằng phím `Escape`, và trả focus về nút kích hoạt khi đóng.
- **Phím tắt (Keyboard Shortcuts):** Liệt kê phím tắt (nếu có) và đảm bảo không xung đột với phím tắt trình duyệt / screen reader.

### 3.3. Visual, Cognitive & Motor
- **Độ tương phản màu (WCAG AA):** Đạt tối thiểu `4.5:1` cho văn bản thường và `3:1` cho chữ lớn / thành phần UI (ưu tiên dùng token chuẩn WCAG AA từ `docs/web_design_system_v2_spec.md` / `packages/ui/src/tokens.ts`).
- **Kích thước vùng chạm (Touch Target):** Tối thiểu `44x44px` cho mọi phần tử tương tác (ưu tiên `48x48px` cho thao tác hiện trường / đeo găng tay theo Design System v2).
- **Thông báo lỗi & Trạng thái rõ ràng:** Không truyền đạt lỗi hay trạng thái chỉ bằng màu sắc — luôn kết hợp text mô tả cụ thể, icon hoặc nhãn trạng thái.
- **Hỗ trợ giảm chuyển động:** Tôn trọng `@media (prefers-reduced-motion: reduce)` trên Web và Accessibility Reduce Motion trên Mobile (tắt/giảm animation không cần thiết).

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] Type-check / Lint / Unit & Integration Tests cho các workspace bị ảnh hưởng.
- [ ] Kiểm tra thủ công điều hướng bàn phím & screen reader / touch targets.
- [ ] *(Nếu chạm `tradie-mate-web` và có Playwright MCP)* Chụp Accessibility Tree bằng tool `browser_snapshot` để xác minh cấu trúc ARIA thực tế trước khi hoàn thành.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `PENDING_HUMAN_APPROVAL`
- **Người duyệt:** `<Tên / Handle>`
- **Ngày duyệt:** `<YYYY-MM-DD>`
- **Ghi chú / Điều kiện kèm theo:** `<Không có / Chi tiết yêu cầu chỉnh sửa>`
