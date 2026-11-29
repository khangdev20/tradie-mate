# ADR: Dùng Puck (@measured/puck) cho trình dựng website SiteEditor

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-web`
- **Spec liên quan:** N/A. Nguồn thiết kế: `design/SiteEditor.dc.html` (+ `SiteTemplates`, `SitePublished`). Liên quan: [ADR bộ component dashboard](./2026-11-29-web-dashboard-component-library.md).

---

## 1. Context & Vấn đề cần giải quyết
- `design/SiteEditor.dc.html` là một **trình dựng website kéo-thả** (page builder) cho tradie: top bar lưu/preview/publish, cột trái danh sách khối (`.bl`), canvas preview chọn được từng khối (`.pv` + tag "selected"), panel phải sửa thuộc tính khối (field, color swatch `.sw`, toggle `.tg2`, template chip `.tp`), thư viện khối (`.lib`). `SiteTemplates` chọn mẫu khởi đầu (`.tpl`).
- Artboard gốc **không dùng thư viện** nào (HTML/CSS/SVG/JS thuần qua engine Claude Design). Nếu tự viết, ta phải làm lại toàn bộ cơ chế kéo-thả, chọn khối, undo, serialize dữ liệu trang — tốn công và dễ lỗi.
- Người dùng đề xuất dùng **Puck (`@measured/puck`)** — visual editor mã nguồn mở cho React.
- **Phiên bản/ràng buộc đã kiểm (2026-11-29):**
  - Puck mới nhất trên npm: **`0.20.2`** (còn nhánh canary `0.21.0`).
  - Web: **Next.js 16.3.4 + React 19.2.4 + Turbopack**.
  - Discussion chính thức `puckeditor/puck#1568` nêu Puck ở trạng thái **"Stable Beta / Active Integration" với Next.js 16 + Turbopack** (không phải "đã GA hoàn toàn"). ⇒ cần smoke-test build thật trước khi chốt.
  - Puck có recipe Next.js App Router sẵn (`<Puck>` để edit, `<Render>` để hiển thị trang đã lưu).

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Chọn): Puck làm engine kéo-thả, components dựng từ bộ `ds/` + `dash/` hiện có
- **Mô tả kỹ thuật:**
  - Cài `@measured/puck@^0.20.2` vào `tradie-mate-web`.
  - **Puck config:** khai báo các "block" cho website của tradie (Hero, About, Services/Price list, Gallery, Reviews, Contact/Book, Map…) — mỗi block là một React component **bọc lại component `ds/` sẵn có** (Button, Card, FeatureCard, Rating, SearchBar…), đúng design tokens `--tm-*`. Puck chỉ lo kéo-thả + form sửa field; giao diện khối vẫn là design của ta.
  - **Route (App Router):**
    - `/(dash)/edit-site` (hoặc theo cấu trúc route group dashboard) render `<Puck config data onPublish>` — khung chỉnh sửa.
    - Trang website công khai render `<Render config data>` từ dữ liệu đã lưu.
  - **Chrome (vỏ) của editor** — top bar, block list, panel phải, preview — ưu tiên dùng **component Puck override/slots** để khớp look design; phần vỏ nào Puck không cho tùy biến đủ thì bọc bằng component `dash/` (TopBar, panel). SiteTemplates = màn chọn mẫu → nạp `data` mặc định vào Puck.
  - **Dữ liệu:** prototype lưu tạm (state/localStorage), **không wire API** (đúng phạm vi "prototype UI").
  - `'use client'` cho editor (Puck chạy client). Trang `<Render>` có thể là server component.
- **Ưu điểm:** không phải tự viết engine kéo-thả/undo/serialize; nhanh; vẫn giữ 100% design vì block là component của ta; Puck open-source (MIT), self-hosted, không khóa nhà cung cấp.
- **Nhược điểm / Trade-offs:** thêm 1 dependency ~lớn; Puck + Next 16/Turbopack mới ở mức beta-ổn định → rủi ro lỗi build; look mặc định của vỏ Puck khác design, phải override CSS để khớp.
- **Rủi ro & giảm thiểu:**
  - *Build Next 16/Turbopack lỗi:* smoke-test `npm run build` ngay sau khi cài + dựng 1 block tối thiểu; nếu vỡ, thử `0.21 canary` hoặc chạy editor route ở chế độ không prerender.
  - *Vỏ Puck lệch design:* dùng token `--tm-*` + CSS override; nếu không khớp đủ, giữ vỏ `dash/` của ta và chỉ nhúng canvas Puck.
  - *Bảo mật:* dữ liệu trang do người dùng nhập → khi wire API (ngoài phạm vi) phải sanitize trước khi `<Render>`.

### Phương án B (đã cân nhắc): tự viết page-builder bằng component `dash/`
- **Lý do không chọn:** phải tự làm kéo-thả, chọn khối, undo, serialize — nhiều việc, dễ lỗi, trùng với thứ Puck đã làm tốt. Người dùng đã chọn Puck.

### Phương án C (đã cân nhắc): editor dạng form (không kéo-thả)
- **Lý do không chọn:** không khớp design SiteEditor (vốn là canvas kéo-thả trực quan).

---

## 3. Pre-Decision Human Accessibility & UX Audit
- **Semantics/Screen reader:** vỏ editor của ta (`dash/TopBar`, panel) dùng `<header>`, `<nav>`, `<button>`, `<label>` chuẩn; canvas Puck là vùng `application`/`group` có nhãn. Trang công khai `<Render>` xuất HTML ngữ nghĩa từ các block (mỗi block tự đặt heading đúng cấp: 1 `<h1>` cho Hero, `<h2>` cho mục).
- **Keyboard:** Puck hỗ trợ thao tác bàn phím cho kéo-thả/chọn khối; ta kiểm thực tế và bổ sung nhãn. Panel field là form bàn phím chuẩn; focus ring `--tm-cta`.
- **Visual/Motor:** màu/chữ theo `--tm-*` (đạt AA như ADR dashboard). Vùng chạm nút vỏ ≥44 (block list `.bl` 48, icon button `.ib` nâng hit ≥44). Swatch chọn màu có nhãn tên màu + viền chọn, không chỉ dựa màu.
- **Giảm chuyển động:** tôn trọng `prefers-reduced-motion` cho mọi animation vỏ.
- *Lưu ý:* a11y bên trong Puck do thư viện quyết định một phần → sẽ chụp Accessibility Tree để kiểm, và ghi nhận giới hạn nếu có.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `npm run type-check`, `npm run lint`, `npm run build` cho `tradie-mate-web` **ngay sau khi cài Puck** (smoke-test Next 16 + Turbopack).
- [ ] Dựng tối thiểu: 1 Puck config + 2–3 block (Hero, Services, Contact) bọc component `ds/`; trang `/edit-site` (editor) + 1 trang `<Render>` demo.
- [ ] Trang catalog/demo build được; editor route chạy client không vỡ prerender.
- [ ] *(Nếu có Playwright MCP + localhost được phép)* mở editor, `browser_snapshot` kiểm roles/labels/heading.
- [ ] Kiểm thủ công bàn phím cho kéo-thả/chọn khối (ghi chú nếu chưa làm).

### Follow-up (ngoài phạm vi ADR này)
- Wire lưu/nạp dữ liệu trang qua API; sanitize nội dung người dùng.
- Dựng đủ bộ block khớp mọi mục website trong design; map SiteTemplates → data mặc định; SitePublished → `<Render>` + nút publish thật.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Duyệt phương án A trong chat ("Duyệt ADR, cài Puck và dựng editor, làm phương án A nhé"). Phạm vi: cài `@measured/puck`, dựng Puck config + vài block bọc `ds/`, route `/edit-site` (`<Puck>`) + 1 trang `<Render>` demo, prototype (chưa wire API).
