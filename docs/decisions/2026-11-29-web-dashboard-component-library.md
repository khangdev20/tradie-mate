# ADR: Bộ UI component cho web dashboard "Site*" (cổng quản lý website của tradie)

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-web`
- **Spec liên quan:** N/A. Nguồn thiết kế: 19 artboard `design/Site*.dc.html` (Website overview). Liên quan: [ADR bộ component website](./2026-11-28-web-ui-component-library.md) (bộ marketing `src/components/ds`), và `design/design-rules.json` v2.2.

---

## 1. Context & Vấn đề cần giải quyết
- `design/` có một cụm **19 artboard mới** tiền tố `Site*` (1440px, trừ `SiteIntro`/`SiteSms`/`SiteTrack` 390px). Đây là một **web dashboard** riêng — cổng để tradie quản lý website + việc kinh doanh: Overview, Enquiries, Customers, Schedule, Payments, Reviews, Traffic, Edit site, Domain, Team, Reports, Integrations, Settings, Plan and billing, Templates, Published.
- **Chưa có gì được build:** không route, không component. `tradie-mate-web/src/components/ds` hiện chỉ phục vụ các trang **marketing** (Landing, Find, Join…): nó không có app-shell (sidebar cố định), data table, hay chart lớn.
- Pattern lặp lại qua mọi artboard `Site*` (đã đọc `SiteDashboard`, `SiteTraffic`, `SiteCustomers`):
  - **App-shell:** `<aside>` 248px nền `#F3F2EE` + `<main>` cuộn, padding 44/56.
  - **Sidebar:** logo 34px, workspace switcher (avatar vuông + tên + "3 people" + chevron), nav theo nhóm có section-label (`RUN THE BUSINESS` / `WEBSITE` / `BUSINESS`), mỗi mục 40px, icon 20 + nhãn, badge số (xanh) hoặc chấm 8px (cam) bên phải, mục active nền trắng + chữ ink/500, cuối cùng là "Back to the app".
  - **Page header:** h1 32/600 ls-0.8 + dòng status (chấm + chữ) hoặc lead, cụm nút phải (View site / Edit site).
  - **Card** `#F3F2EE` r16 p24; **cap** (eyebrow) 12/600 ls-1 xanh; **dotted-leader row** (nhãn … giá trị); **segmented** 3 đoạn; **filter chip** có số đếm; **search input** 44h có icon; **data table** (header row + các row 56h chọn được, cột số canh phải) + **detail panel** 340px; **bar chart** SVG (cột xanh, lưới đứt, nhãn trục); **switch** 44x26; **status dot** 8px (xanh/cam/đỏ); **input/textarea/label**; **pill** nền trắng.

### Ràng buộc
- Màu/typography/radius bám `design/design-rules.json` (`colors.core` + mục `web`). Dashboard light-only như phần web hiện tại.
- Không gradient, không box-shadow mới, status = chấm + chữ, touch ≥ 44px — theo `rules[]`.
- Phải là **React/Next.js thật** (component JSX, không render HTML thô), đúng như yêu cầu người dùng đã nêu cho Landing.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Chọn): Thêm thư mục `src/components/dash/` dùng lại token `--tm-*`, không đụng `ds/` marketing
- **Mô tả kỹ thuật:**
  - **Token:** dùng lại toàn bộ `--tm-*` trong `globals.css` (đã khớp design-rules). Dashboard chỉ cần thêm vài giá trị chưa có: nền sidebar = `fill` (#F3F2EE) có sẵn; màu section-label `#8A877E` và hover sidebar `#EAE8E1` — thêm 2 token `--tm-sidebar-label`, `--tm-sidebar-hover` nếu chưa có giá trị tương đương.
  - **Component mới (React, Tailwind + token):**
    - `AppShell`, `Sidebar`, `SidebarNavGroup`, `SidebarNavItem` (badge/dot/active), `WorkspaceSwitcher`, `BackToApp`.
    - `PageHeader` (title + status + lead + actions slot).
    - `DataTable` (`TableHeader`, `TableRow` chọn được, cột số canh phải), `DetailPanel`.
    - `BarChart` (SVG, server-renderable; chỉ phần đổi khoảng thời gian cần `'use client'`), `DottedLeaderRow` (tái dùng `PriceLine` ý tưởng), `Segmented`, `FilterChipCount`, `DashCard`, `Eyebrow` (cap), `SearchInput`, `Switch`, `DashInput`/`DashTextarea`/`DashField`.
  - **Tái dùng từ `ds/`:** `Button` (map bp/bs/bo → primary/secondary/outline), `StatusDot`/`StatusText`, `Avatar`, `Icon` + `icons.ts` (bổ sung icon còn thiếu: lưới/analytics, domain-globe, puzzle/integration, chart-bars…), `Card` nếu hợp.
  - **Chỉ component + 1 trang catalog dev** `/dash-design` (noindex, `notFound()` ở production) để duyệt giao diện. **Không** dựng 19 route tính năng trong ADR này — đó là bước sau, từng trang một.
  - Mặc định Server Component; chỉ `Sidebar` (active theo path), `Segmented`, `FilterChip`, `DataTable` (chọn dòng), `WorkspaceSwitcher`, `BarChart` (đổi kỳ) là `'use client'`.
- **Ưu điểm:** không đụng marketing DS đang chạy; token dùng chung nên nhất quán; tách `dash/` rõ ràng theo ngữ cảnh app-shell.
- **Nhược điểm / Trade-offs:** có hai thư mục component (`ds/` marketing + `dash/` app-shell); một ít icon phải thêm vào `icons.ts`.
- **Rủi ro & giảm thiểu:** trùng tên component giữa 2 thư mục → đặt tên rõ (`DashCard` vs `Card`) hoặc tái dùng trực tiếp; ghi chú trong barrel.

### Phương án B (đã cân nhắc): nhồi dashboard vào `ds/` hiện tại
- **Lý do không chọn:** `ds/` là bộ marketing (Section/Hero/FeatureCard…); trộn app-shell vào làm barrel rối và dễ lẫn ngữ cảnh.

### Phương án C (đã cân nhắc): render HTML artboard thô (dangerouslySetInnerHTML)
- **Lý do không chọn:** người dùng đã yêu cầu rõ "React chứ không render HTML". Mất type-check, next/link, next/image, không tái dùng.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `<aside>` cho sidebar; `<nav aria-label="Business">` với các nhóm là `<ul>`/`<li>`; mục điều hướng là `next/link`, mục active có `aria-current="page"`.
- `<main id="main">` một `<h1>` mỗi trang (PageHeader). Section trong trang dùng `<h2>`/`<h3>`.
- `DataTable`: dùng `<table>` ngữ nghĩa (`<thead>/<th scope="col">`, `<tbody>/<tr>`), hàng chọn được là `<button>`/`<a>` với `aria-current` hoặc `aria-selected`; không chỉ dựa vào nền xám.
- Badge số và chấm trạng thái luôn kèm chữ cho screen reader (ví dụ "Enquiries, 3 new"); icon trang trí `aria-hidden`.
- `BarChart` SVG có `role="img"` + `aria-label` tóm tắt; số liệu cũng có ở bảng chữ bên cạnh.
- `WorkspaceSwitcher` là `<button aria-haspopup aria-expanded>`.

### 3.2. Keyboard & Navigation
- Focus ring `:focus-visible` 2px `--tm-cta` offset 2 cho mọi mục nav, nút, hàng bảng, chip, segment.
- Segmented/FilterChip theo WAI-ARIA (radiogroup/roving hoặc toggle button `aria-pressed`).
- Dropdown WorkspaceSwitcher: focus trap khi mở, `Escape` đóng và trả focus; hàng bảng điều hướng bằng Tab theo DOM.
- Skip link "Skip to content" → `#main`.

### 3.3. Visual, Cognitive & Motor
- Màu lấy từ `--tm-*` (đạt AA như đã đo ở ADR web trước). Lưu ý `#8A877E` (section-label) trên nền `fill` chỉ ~3.1:1 — **chỉ dùng cho nhãn nhóm chữ hoa cỡ nhỏ không mang nội dung thiết yếu**, hoặc thay bằng `--tm-muted` (#605E58) để đạt AA. Sẽ chốt khi code: ưu tiên `muted`.
- Trạng thái (overdue/owing/attention) luôn chấm + chữ, không chỉ màu. Màu cam dùng `warn-text`/`warn-dot`, đỏ `danger-text`/`danger-dot`.
- Vùng chạm: mục nav 40px hiển thị nhưng hit-area nâng ≥44; nút 48; search 44; switch 44x26 (hit ≥44).
- `prefers-reduced-motion`: chart không auto-animate; chuyển kỳ không cần motion.
- Responsive: dưới `navBreakpoint` (768) sidebar thu thành drawer/menu; bảng cuộn ngang hoặc xuống thẻ.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `npm run type-check`, `npm run lint`, `npm run build` cho `tradie-mate-web`.
- [ ] Trang catalog `/dash-design` build được, `notFound()` ở production, `robots: noindex`.
- [ ] *(Nếu có Playwright MCP + localhost được phép)* mở `/dash-design`, `browser_snapshot` kiểm tra roles/labels/heading/table semantics; thử sidebar ở 390px.
- [ ] Kiểm thủ công bàn phím + screen reader (ghi chú nếu chưa làm trong phiên).

### Follow-up (ngoài phạm vi ADR này)
- Dựng từng route `Site*` thật bằng bộ component này (Overview → `/dashboard`, Customers → `/dashboard/customers`, …).
- Bổ sung icon còn thiếu vào `icons.ts` (và đồng bộ app nếu cần).
- Quyết định cấu trúc route group (ví dụ `src/app/(dash)/dashboard/...`).

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Người dùng duyệt trong chat ("Duyệt ADR, dựng component và trang catalog"). Phạm vi: bộ component `src/components/dash/` + trang catalog dev `/dash-design`. Không dựng 19 route tính năng ở bước này. Dùng `--tm-muted` cho section-label (bỏ `#8A877E` dưới AA).
