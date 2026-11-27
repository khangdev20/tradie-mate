# ADR: Bộ UI component cho website theo Claude Design

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-web` (cộng `design/design-rules.json`)
- **Spec liên quan:** N/A. Nguồn thiết kế: canvas Claude Design "TradieMate — App & Website Screens" (bản 1795784406-c850), gồm 12 artboard website: Landing, Join, Find, ProfileWeb, Offer, Book, CustomerPay, Welcome, Guide, Track, Home, Profile. Liên quan: [ADR bộ component mobile](./2026-11-28-mobile-ui-component-library.md).

---

## 1. Context & Vấn đề cần giải quyết
- Web hiện chạy theo `docs/web_design_system_v2_spec.md` (Design System v2, commit `c6dc4cc`): badge tô nền (`.b-ok`…), card trắng có đổ bóng (`--shadow-card`), list row dạng card, icon MaterialCommunityIcons dạng fill, nút bo 10px cao 44px.
- Design mới cho website đi hướng khác:
  - **Nền:** canvas `#FAFAF8` có lưới "giấy kẻ ô" 44px; các section xen kẽ `#F1EFE8` và dải xanh rừng `#1F3D2B`.
  - **Card:** phẳng, không viền, không bóng, bo 24px (marketing) hoặc 16px (panel).
  - **Nút:** cao 56px, bo 16px; nút trong form và nav cao 44px, bo 12px.
  - **Trạng thái:** chấm 7px kèm chữ, thay cho badge tô nền.
  - **Icon:** SVG nét 1.75, cùng bộ với app.
  - **Chữ:** H1 64px, H2 40px, H3 20px, đoạn dẫn 19px, nội dung 15–16px.
- Người dùng yêu cầu: **chỉ dựng UI component cho website, chưa làm tính năng** (không đổi trang hiện có, không nối API).

---

## 2. Phương án đề xuất & Trade-offs
### Phương án A (Chọn): `src/components/ds/` trong web + token `--tm-*` chạy song song với token v2
- **Mô tả kỹ thuật:**
  - **Token:** thêm vào `globals.css` một khối `--tm-*` lấy từ `design-rules.json` v2.2 (thêm mục `web`) và bridge sang Tailwind v4 bằng tên mới không trùng với v2, ví dụ `bg-canvas`, `bg-fill`, `bg-fill-soft`, `border-hairline`, `text-muted`, `bg-forest`, `text-tm-h2`, `rounded-tm-card`. Token và class v2 (`--bg-base`, `.btn-p`, `.badge`…) **giữ nguyên** để trang hiện có không đổi.
  - **Component:** React, dùng Tailwind utility với token mới. Mặc định là Server Component; chỉ component cần state hoặc sự kiện mới đánh dấu `'use client'` (SiteHeader có menu mobile, ChipGroup, RadioList, FilterChip, Disclosure).
  - **Icon:** cùng bộ path với `tradie-mate-app/src/components/ds/Icon.tsx`, render inline SVG theo `currentColor`. Sprite MCI cũ vẫn để cho trang v2.
  - **Trang catalog `/design`:** liệt kê toàn bộ component để duyệt giao diện. Trang này trả `notFound()` ở production và có `robots: noindex`.
  - Không sửa `packages/ui`: gói này viết bằng inline style theo v2 và đang được 4 trang dùng. Sẽ thay dần khi làm lại từng trang.
- **Ưu điểm:** không trang nào hiện có bị đổi giao diện; component mới khớp design và có thể ráp trang ngay.
- **Nhược điểm / Trade-offs:** `globals.css` tạm thời có hai bộ token (v2 và `--tm-*`) cho đến khi chuyển xong các trang. Path icon bị nhân đôi giữa app và web, vì app (React Native) không import được file `.tsx` của react-dom.
- **Rủi ro & Cách giảm thiểu:** dùng nhầm bộ token thì giảm bằng ghi chú trong `globals.css` và barrel `ds/index.ts`. `docs/web_design_system_v2_spec.md` sẽ lỗi thời một phần; ADR này ghi rõ design mới thay thế v2 cho các component mới.

### Phương án B: Sửa thẳng token v2 sang giá trị mới
- **Lý do không chọn:** đổi `--bg-surface`, `--border-strong` và bỏ shadow sẽ làm vỡ landing hiện tại cùng 4 trang `/marketplace`, `/p/[slug]`, `/track/[token]`, `/enterprise` trong khi chưa làm lại layout.

### Phương án C: Đưa component web vào `packages/ui`
- **Lý do không chọn:** gói đó không có Tailwind. Muốn vậy phải cấu hình `@source` chéo package, trong khi app mobile vẫn không dùng chung được. Sẽ cân nhắc lại khi có trang thứ hai (ví dụ cổng enterprise) cần cùng component.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Element HTML gốc:**
  - `<button>` cho hành động, `<a>`/`next/link` cho điều hướng (`ButtonLink`).
  - `<header>`, `<nav aria-label="Primary">`, `<footer>` và `<section aria-labelledby>`.
  - `<details>/<summary>` cho FAQ, nên không cần JS và bàn phím chạy sẵn.
  - `<fieldset>/<legend>` cho nhóm chip và nhóm radio (dùng `role="radiogroup"` với `role="radio"` và `aria-checked`).
- **Heading:** `SectionHeader` nhận `as="h2"|"h3"`. Mỗi trang có đúng một `h1` (component `Display`). Card dùng `h3`.
- **Nhãn:**
  - Mọi input đều có `<label htmlFor>`. Lỗi gắn bằng `aria-describedby` cùng `aria-invalid`.
  - `IconButton` bắt buộc có `aria-label` (ràng buộc qua TypeScript). Icon trang trí có `aria-hidden`.
  - Rating đọc thành "4.8 trên 5, 47 đánh giá".
  - `ProgressSteps` dùng `<ol>`, bước hiện tại có `aria-current="step"`.
- **Trạng thái:** `StatusText` luôn có chữ. Thẻ tradie đang chọn trong kết quả tìm kiếm có `aria-current="true"`, không chỉ dựa vào vạch xanh.

### 3.2. Keyboard & Navigation
- **Focus:** vòng focus `:focus-visible` 2px màu `--tm-cta`, offset 2px, cho mọi component tương tác. Trên dải xanh rừng dùng vòng trắng.
- **Menu mobile của SiteHeader:** nút có `aria-expanded` và `aria-controls`. Phím `Escape` đóng menu và trả focus về nút. Không cần focus trap vì menu đẩy nội dung xuống, không phủ lên trang.
- **Skip link:** `SiteHeader` render link "Skip to content" trỏ tới `#main`.
- **Thứ tự Tab:** theo DOM. Không dùng `tabindex` dương.

### 3.3. Visual, Cognitive & Motor
- **Tương phản (WCAG):**

  | Cặp màu | Tỉ lệ |
  |---|---|
  | muted `#605E58` / fillSoft `#F1EFE8` | 5.63 |
  | subtle `#686660` / fillSoft | 4.99 |
  | cta `#2E6B45` / fillSoft (link) | 5.52 |
  | trắng / forest `#1F3D2B` | 11.93 |
  | `#CFE0D3` / forest (đoạn dẫn trên dải xanh) | 8.67 |
  | `#C0DD97` / forest (icon) | 7.97 |

  Design có dùng `#8A8780` (chữ "(EXAMPLE)") nhưng màu này chỉ đạt 3.12 trên `#F1EFE8`, **không đạt**, nên component dùng `subtle` thay thế.
- **Vùng chạm:** nút nhỏ nhất 44px; chip, link nav và link footer cao tối thiểu 44px (design để link footer 24px, mình nâng lên 44px).
- **Lỗi và trạng thái:** dùng icon cùng chữ, không chỉ dựa vào màu.
- **Giảm chuyển động:** chevron của FAQ xoay bằng `transition`, chấm chạy trên lưới hero là CSS animation. Cả hai đều tắt trong `@media (prefers-reduced-motion: reduce)`.
- **Responsive:** grid tự xuống hàng (`auto-fit, minmax`). Nav thu thành menu dưới 768px. Bảng giá và card đổi thành một cột trên điện thoại.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [x] `npm run type-check`, `npm run lint`, `npm run build` cho `tradie-mate-web`.
- [x] Playwright MCP: mở `/design`, chụp `browser_snapshot` (Accessibility Tree) để kiểm tra roles, labels và thứ bậc heading; thử menu mobile ở 390px.
- [ ] Kiểm tra thủ công bằng VoiceOver/NVDA (chưa làm trong phiên này).

### Follow-up (ngoài phạm vi)
- Làm lại landing, `/marketplace` (Find), `/p/[slug]` (ProfileWeb), `/track/[token]` bằng component mới.
- Thêm các trang mới: Join, Offer, Book, CustomerPay, Welcome, Guide, Home.
- Sau khi chuyển xong: xoá token và class v2, sprite MCI, `packages/ui`; đánh dấu `web_design_system_v2_spec.md` là superseded.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-28
- **Ghi chú / Điều kiện kèm theo:** Người dùng yêu cầu trong chat: "bây giờ đến component cho website nhé không code tính năng nhé", tiếp nối việc đã duyệt cách làm tương tự cho mobile. Phạm vi giới hạn ở UI component và trang catalog dev. ADR lưu vết phương án; người dùng có thể xem lại và yêu cầu chỉnh.
