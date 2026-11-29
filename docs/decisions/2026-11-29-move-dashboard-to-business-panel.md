# ADR: Chuyển dashboard prototype (dash) sang tradie-mate-business/panel, đưa components/dash vào packages/ui

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-web` (bỏ các route `(dash)` + `components/dash`), `tradie-mate-business/panel` (nhận các trang), `packages/ui` (nhận bộ component dùng chung)
- **Phụ thuộc:** ADR-0006 `2026-11-28-business-website-service-architecture.md` (APPROVED). ADR này **triển khai** đúng ADR-0006, **không sửa** nó.

---

## 1. Context & Vấn đề cần giải quyết
- Tôi (agent) đã dựng 27 route control panel dưới `tradie-mate-web/src/app/(dash)/` và bộ component `tradie-mate-web/src/components/dash/`. Đây là **lệch ADR-0006**: ADR-0006 (APPROVED) đã chốt **panel + editor sống ở `tradie-mate-business/panel`** (service riêng, DB riêng, dùng chung auth/entitlement qua outbox), và **design system dùng chung ở `packages/ui`**.
- `tradie-mate-business/panel` đã là một Next.js app thật (`@tradiemate/business-panel`, Next 16, có `sign-in`, `sites`, `lib/api.ts`, react-query, dùng `@tradiemate/ui`). Nó đọc dữ liệu từ core API, session Better Auth, panel không giữ token.
- Người dùng đề xuất: chuyển `(dash)` → `panel`, `components/dash` → `packages/ui`. Nếu giữ ở web thì phải sửa ADR-0006. → **Chọn chuyển** (đúng ADR-0006, không phải sửa).

### Vướng mắc kỹ thuật phải giải (then chốt)
1. **Hệ CSS khác nhau.**
   - `components/dash` + `components/ds` dùng **Tailwind v4 + token `--tm-*`** khai trong `tradie-mate-web/src/app/globals.css`.
   - `packages/ui` hiện là **class recipe v2** (`.btn`, `.btn-p`…) không Tailwind, dựa vào globals.css của app host.
   - `panel` hiện dùng **CSS class riêng** (`panel-btn`, `panel-table`…), không Tailwind.
   - ⇒ Đưa `dash/` vào `packages/ui` buộc chốt: token `--tm-*` + Tailwind sống ở đâu để **cả web và panel** dùng được.
2. **Prototype vs wired.** Các route `(dash)` của tôi là **prototype static, no-API** (dữ liệu mẫu). `panel` thật thì wire core API. ADR này giữ prototype khi chuyển; wire API là việc sau.
3. **Editor.** `(dash)` liên kết `/edit-site` (Puck) ở web. ADR-0006 nói "panel + editor". Puck editor cũng nên về panel — nhưng tách thành ADR/bước riêng để không phình ADR này.
4. **Ranh giới import (ADR-0006):** `packages/*` không được import app; panel chỉ import `packages/*`. Bộ `dash/` khi vào `packages/ui` **không được** phụ thuộc gì của `tradie-mate-web`.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Chọn): Chuyển dash + ds dùng chung vào `packages/ui`, trang vào `panel`; `packages/ui` tự mang token + Tailwind preset
- **Mô tả kỹ thuật:**
  - **packages/ui:**
    - Tạo `packages/ui/src/dash/*` = bộ component dashboard (Sidebar, DashLayout, WorkspaceSwitcher, PageHeader, DashCard, Controls, DataTable, BarChart, nav…) và các `ds/` mà dash phụ thuộc (Button, Icon, Status, Card, Form…). Đây là các component **Tailwind + token `--tm-*`**, khác hẳn bộ v2 class-recipe hiện có.
    - Token `--tm-*` + `@theme` + utility `tm-grid` chuyển thành **một CSS nguồn trong `packages/ui`** (ví dụ `packages/ui/src/styles/tokens.css`) export được, để web và panel cùng `@import`. Tránh nhân đôi giữa 2 app.
    - Giữ bộ v2 cũ (`AppButton`…) để 4 trang web v2 (`/marketplace`, `/p`, `/track`, `/enterprise`) không vỡ; đánh dấu deprecated.
    - `packages/ui` cần Tailwind v4 nhận diện class trong source của nó (`@source` trỏ tới `packages/ui` từ app, hoặc build CSS kèm). Chốt cách ở mục 4.
  - **panel:** bật Tailwind v4 + `@import` token từ `packages/ui`; chuyển 27 route `(dash)` vào `tradie-mate-business/panel/src/app/` (bỏ route group `(dash)`, panel là chính nó). Các trang import component từ `@tradiemate/ui` thay vì `@/components/dash`. Giữ **prototype static** (chưa thay `lib/api.ts`).
  - **tradie-mate-web:** xoá `src/app/(dash)/` và `src/components/dash/`. Trang catalog `/dash-design` hoặc chuyển sang panel, hoặc bỏ. Web giữ landing/marketing/khách như cũ.
  - **Puck `/edit-site` + `/site-preview`:** tách bước sau (ADR riêng) — hoặc chuyển vào panel cùng lúc; mặc định ADR này **để lại ở web tạm**, panel link sang, để giảm rủi ro một lần đổi quá lớn.
- **Ưu điểm:** đúng ADR-0006; một design system dùng chung thật; web nhẹ lại.
- **Nhược điểm / Trade-offs:** phải thiết lập Tailwind v4 cho `packages/ui` + `panel` (hiện panel không dùng Tailwind); `packages/ui` giờ có **hai** hệ (v2 class-recipe cũ + dash Tailwind mới) tới khi web v2 được thay.
- **Rủi ro & giảm thiểu:**
  - *Tailwind không quét được class trong `packages/ui`*: dùng `@source "../../packages/ui/src"` trong CSS của mỗi app, smoke-test build ngay.
  - *Token nhân đôi*: đặt token ở **một** file trong `packages/ui`, cả hai app `@import`.
  - *Đổi quá lớn một lần*: làm theo thứ tự — (1) token+component vào `packages/ui` và cho WEB import lại để vẫn xanh; (2) mới chuyển trang sang panel; mỗi bước type-check/lint/build.

### Phương án B (đã cân nhắc): Giữ `(dash)` ở `tradie-mate-web`, sửa ADR-0006
- **Mô tả:** viết ADR sửa ADR-0006 cho phép panel sống trong web.
- **Lý do không chọn:** phá ranh giới cốt lõi của ADR-0006 (service riêng, DB riêng, deploy riêng, tách repo được sau này). Panel đọc core API + Better Auth; nhét vào web (vốn là landing/khách) làm lẫn ranh giới và deploy. Người dùng cũng nghiêng về chuyển.

### Phương án C (đã cân nhắc): copy component sang panel, không qua `packages/ui`
- **Lý do không chọn:** nhân đôi design system giữa web và panel, lệch nhau theo thời gian. ADR-0006 đã chốt dùng chung qua `packages/*`.

---

## 3. Pre-Decision Human Accessibility & UX Audit
- Di chuyển không đổi UI đã duyệt; a11y của bộ `dash/` (table ngữ nghĩa, `aria-current` nav, dot+text status, focus ring, switch role) **giữ nguyên** khi vào `packages/ui`.
- Panel đã có nền a11y (status bằng text, table có `<caption>`/`scope`). Sau khi chuyển, mỗi trang vẫn một `<h1>` (PageHeader), sidebar `aria-current`.
- Rủi ro a11y khi đổi CSdS: nếu token/Tailwind chưa nạp đúng, màu/contrast có thể sai — mitigate bằng build + kiểm 1 trang trước khi chuyển hết.
- Không thêm animation; giữ `prefers-reduced-motion` của component.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
Làm theo thứ tự, mỗi bước phải xanh trước khi sang bước sau:
- [ ] **B1 — packages/ui:** thêm bộ `dash`+`ds` Tailwind + `tokens.css`. `npm run type-check -w @tradiemate/ui`. Web trỏ import sang `@tradiemate/ui` cho dash; `tradie-mate-web` type-check/lint/build vẫn xanh (web tạm vẫn chứa route `(dash)` nhưng import từ package).
- [ ] **B2 — panel:** bật Tailwind v4 + `@import` token; chuyển 27 route vào `tradie-mate-business/panel`. `npm run type-check` + `next build` cho panel xanh, liệt kê đủ route.
- [ ] **B3 — web dọn dẹp:** xoá `src/app/(dash)` + `src/components/dash` khỏi web; web type-check/lint/build xanh, không còn tham chiếu.
- [ ] ESLint `no-restricted-imports`: xác nhận `packages/ui` không import gì của app; panel không import `tradie-mate-api`.
- [ ] *(Nếu có Playwright MCP + localhost)* mở 1 trang panel, `browser_snapshot` kiểm a11y.

### Follow-up (ngoài phạm vi ADR này)
- Chuyển Puck editor (`/edit-site`, `/site-preview`) từ web sang panel.
- Thay dữ liệu prototype trong panel bằng wire core API thật (ADR/bước riêng).
- Thay dần 4 trang web v2 (`/marketplace`, `/p`, `/track`, `/enterprise`) sang bộ mới, rồi bỏ v2 class-recipe trong `packages/ui`.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Duyệt trong chat ("Duyệt ADR, chuyển dash sang panel + packages/ui"). Phương án A, 3 bước. Giữ prototype no-API; Puck editor để lại web tạm (follow-up). Tuân thủ ADR-0006, không sửa ADR-0006.
