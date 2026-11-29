# ADR-0009: Init TradieMate Business — năm app chạy được với một luồng publish end-to-end

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-business/* (api, worker, db, sites, panel)`, chạm nhẹ `tradie-mate-api` (2 thay đổi auth), `packages/*` (contracts, auth, ui, site-sections, **site-schema → v2**), gốc repo (workspaces, scripts, CI, eslint boundaries)
- **Sửa đổi:** 2026-11-29 (lần 2) — spec cập nhật thêm **Templates từ ngày đầu**: site-schema v2 (tách layout/content), bảng `templates` thứ 9, 2 route template, seed 3 template free, mã lỗi `TEMPLATE_REQUIRED`. Đưa về PENDING chờ duyệt lại.
- **Spec liên quan:** `docs/specs/2026-11-29-business-init.md`
- **Phụ thuộc:** ADR-0006 (kiến trúc Business website service, APPROVED), ADR-0007 (core outbox + internal entitlements API, APPROVED)

---

## 1. Context & Vấn đề cần giải quyết

Thư mục `tradie-mate-business/` hiện đã được đổi tên và khai báo là workspace ở gốc repo, nhưng năm app con (`api`, `worker`, `db`, `sites`, `panel`) mới chỉ là khung rỗng (chỉ có `README.md` và thư mục con trống). Mục tiêu của bước Init là biến khung rỗng này thành năm app chạy được, với **đúng một luồng end-to-end hoạt động**:

> Một thay đổi plan ở core (`entitlements.changed`) → mở khóa quyền publish → `POST /sites/:id/publish` build một site **từ một template** bằng Astro → upload lên R2 → khách mở được trang trên `<slug>.<site domain>` ở staging.

**Templates có mặt từ ngày đầu (bổ sung spec lần 2).** Một site chia hai phần: **layout** do template quyết định, và **content** (chữ, giá, ảnh) thuộc về tradie. `SiteDocument` v1 trộn hai phần trong mỗi section nên đổi template sẽ xoá sạch chữ của tradie. Vì vậy init thay bằng **schema v2** *trước khi* có site thật (v1 chưa có dữ liệu, không cần migrate). Template đưa vào data model ngay từ migration đầu vì sau này template store bán template, và đổi định dạng site khi đã có site thật thì rất tốn kém.

**Không build màn hình sản phẩm nào ở bước này.** Mỗi màn hình vẫn phải có UI ADR riêng theo AGENTS.md giai đoạn 2. Panel chỉ có một trang liệt kê site để chứng minh wiring.

**Ràng buộc hiện có:**
- Tuân thủ ADR-0006 (Astro static một build/site, R2, Cloudflare for SaaS, Postgres AU riêng) và ADR-0007 (outbox ký HMAC, internal entitlements API).
- Mọi app phải khớp stack core (Fastify v5 + TS, Drizzle, BullMQ, Zod, Vitest) để một người làm được cả hai phía.
- Ranh giới import: không app nào trong `tradie-mate-business/` được import `tradie-mate-api`; API↔worker chỉ nối qua Redis queue, không qua import.
- Auth dùng Better Auth của core qua cookie cross-subdomain; panel không bao giờ giữ token.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Init theo đúng layout và contract trong spec, 8 PR tuần tự

- **Mô tả kỹ thuật:**
  - **Năm workspace** `@tradiemate/business-<app>` đúng cây thư mục trong spec.
  - **Site-schema v2 (`packages/site-schema`):** `schemaVersion: 2`. `layoutSection = { id, type, variant, hidden }`; `templatePreset = { templateId, sections: layoutSection[], theme }`; `siteContent` keyed theo section type (hero, priceList, emergencyBar, header, suburbs, guarantee, …) — phần tradie sở hữu; `siteDocument = { schemaVersion:2, slug, templateId, layout: layoutSection[], themeOverrides: Partial<SiteTheme>, content: siteContent }`. Đổi template = thay `layout`, **giữ nguyên** `content` + `themeOverrides`. Section lấy dữ liệu từ core (licence, recent work, reviews, trust bar, book, pay) không nằm trong `content`, điền lúc build. Theme khách thấy = preset theme + `themeOverrides` ở trên.
  - **DB:** migration đầu tạo **9 bảng** (`sites`, `site_versions`, `site_assets`, `custom_domains`, `enquiries`, `traffic_daily`, `entitlements_cache`, `event_inbox`, **`templates`**). Mọi bảng **trừ `templates`** có `org_id`, `created_at`, `updated_at`; mọi query lọc theo `org_id`. `sites` thêm cột `template_id`. `templates` là **global, không theo org**: `id, name, trades, tier (free|paid), stripe_price_id, preset (TemplatePreset jsonb), preview_images, status`; chỉ seed/admin ghi. Chạy bằng `drizzle-kit migrate` trên `BUSINESS_DIRECT_DATABASE_URL`.
  - **Seed:** `db/src/seed/templates.ts` seed **3 template free** (Clean, Photo first, Local services). Ở init mỗi preset chỉ dùng section `hero`; các section khác thêm vào preset khi được build sau.
  - **API (Fastify v5):** 8 route — `GET /health`, `POST /events/core` (xác thực HMAC trên raw body trước khi parse, queue `apply-event`, trả 200 ngay), `GET /v1/sites`, `POST /v1/sites`, `PUT /v1/sites/:id/draft`, **`GET /v1/templates`** (list template live kèm tier/giá/đã mua chưa), **`PUT /v1/sites/:id/template`** (thay layout bằng preset, giữ content + theme; cho phép với template trả phí chưa mua để preview), `POST /v1/sites/:id/publish` (kiểm `website` flag; template trả phí thì kiểm thêm `template:<id>`). Hai plugin theo thứ tự: `session` (ai từ core) → `plan` (org được làm gì từ cache). Error shape `{ error, code, details? }` giống core; mã: `UNAUTHORIZED` 401, `FORBIDDEN_ROLE` 403, `PLAN_REQUIRED` 403, `CORE_UNREACHABLE` 503, `VALIDATION` 422, **`TEMPLATE_REQUIRED` 403** (nêu tên template + giá).
  - **Worker (BullMQ, Redis riêng):** 4 queue — `apply-event` (ghi `event_inbox` idempotent theo event id; upsert `entitlements_cache` chỉ khi `version` cao hơn), `build-site` (Astro build → R2 `sites/<site_id>/v<n>/`, một build/site tại một thời điểm), `reconcile` (3am Brisbane), `cache-sweep` (mỗi giờ đánh dấu cache > 1h là stale). Chỉ worker ghi `entitlements_cache` và `event_inbox`.
  - **Sites (Astro static):** đăng ký 1 section `hero` trong `sectionRegistry`, hoàn thiện `renderSite` (render theo `layout` v2 + `content`); không có client directive → output không JavaScript. `build(siteDocument, coreData)` là hàm worker gọi.
  - **Template flag qua outbox:** template đã mua tới dưới dạng flag `template:<id>: true` trong `entitlements.changed`, cùng đường outbox. Luồng mua (Stripe Checkout, core webhook) **không** nằm trong init; nhưng publish check đã đọc flag này sẵn.
  - **Panel (Next.js 16):** 1 route `/sites` liệt kê site của org với nút Create/Publish và build status; dùng `@tradiemate/ui`; chưa signin → redirect sang core signin; mọi data qua business API bằng React Query, không chạm DB.
  - **Contract với core:** 4 điểm chạm (session check, plan events in, plan pull, job/money reads — cái cuối chưa cần ở init). Ba cái đã có ở core; chỉ cần set `BUSINESS_WEBHOOK_URL`.
  - **CI:** workflow `business` chạy khi đổi `tradie-mate-business/**` hoặc `packages/**` (install, lint boundaries, type-check, Vitest, `next build`, Astro test build của fixture site). Deploy chỉ trên `main`, một job/app.
- **Ưu điểm:** Bám sát 2 ADR đã duyệt; mỗi PR nhỏ, verify được độc lập trong CI; giữ ranh giới rõ; một người làm được cả hai phía.
- **Nhược điểm / Trade-offs:** 8 PR tuần tự chậm hơn làm một cục; cần 2 thay đổi auth ở core (thêm panel URL vào Better Auth `trustedOrigins`, bật cookie cross-subdomain).
- **Rủi ro & Cách giảm thiểu:**
  - *Cookie cross-subdomain không tới được panel* → verify bằng luồng signin thật trên staging trước khi đóng bước panel.
  - *Build race nhiều publish cùng site* → khóa "một build/site tại một thời điểm" trong `build-site`.
  - *Event core lặp hoặc tới trước khi business hiểu type* → `event_inbox` idempotent theo id; type lạ thì lưu và bỏ qua.
  - *Đổi template làm mất chữ của tradie* → tách layout/content ở schema v2; switch chỉ thay `layout`, giữ `content`; đổi đi đổi lại khôi phục được layout cũ.
  - *Đổi định dạng site sau khi có site thật rất tốn* → đưa v2 + templates vào **migration đầu**, khi chưa có dữ liệu v1 nào.

### Phương án B (Thay thế đã cân nhắc): Gộp tất cả vào một PR lớn
- **Lý do không chọn:** Khó review, khó verify từng tầng trong CI, blast radius lớn; trái với "một PR mỗi bước" trong spec.

### Các quyết định open question (đã chốt cùng người dùng ngày 2026-11-29)

| # | Câu hỏi mở (spec) | Quyết định |
| --- | --- | --- |
| 1 | API dùng Fastify v5? | **Có** — giống core (cùng plugin, error shape, test) |
| 2 | Event hook chuyển từ worker sang `POST /events/core` trên API? | **Đồng ý** — worker không có HTTP server |
| 3 | Panel + 2 service chạy ở đâu? | **Chưa quyết** — không chặn code init; chỉ ảnh hưởng deploy/host, chốt trước khi deploy staging |
| 4 | Provider Postgres AU cho DB business? | **Neon** (region AU) — giống core |
| 5 | `<app domain>` và `<site domain>` thật | **Placeholder** trong `.env.example` (`<app domain>`, `<site domain>`); giá trị thật điền sau. Ràng buộc giữ nguyên: site domain phải là **registrable domain khác** với app domain |
| 6 | Một site/org ở init, sau này cần nhiều? | **Một site/org** ở init |

---

## 3. Pre-Decision Human Accessibility & UX Audit

Bước Init chủ yếu là backend/hạ tầng (api, worker, db, sites-build). **Phần duy nhất chạm giao diện người dùng** là **Panel** (`/sites`) và **Sites output** (trang tĩnh Astro). Audit dưới đây áp dụng cho hai phần đó; các app api/worker/db là `N/A — Backend/Infra only`.

### 3.1. Semantics & Screen Reader
- **Panel `/sites`:** dùng semantic thật — `<main>` bọc trang, `<h1>` tiêu đề trang, danh sách site là `<ul>/<li>` hoặc `<table>` có `<caption>`/`<th scope>`; nút Create/Publish là `<button>` thật (không `<div>` click được) từ `@tradiemate/ui`. Build status đổi động dùng `aria-live="polite"`. Mỗi nút Publish có nhãn rõ gồm tên site (vd `aria-label="Publish site Dave Plumber"`), không chỉ chữ "Publish" trơ.
- **Sites output (Astro):** mỗi trang có đúng một `<h1>`, section `hero` dùng `<section>` có heading; ảnh có `alt`. Vì output không JS, không có trạng thái động cần `aria-live`.

### 3.2. Keyboard & Navigation
- **Panel:** thứ tự Tab theo luồng đọc; focus indicator `:focus-visible` rõ (dùng token core). Chưa có modal ở init; nếu Publish mở confirm sau này thì mới cần focus trap — ghi nhận cho UI ADR của màn hình đó.
- **Sites output:** trang tĩnh, link `<a>` chuẩn, điều hướng bàn phím mặc định của trình duyệt là đủ.

### 3.3. Visual, Cognitive & Motor
- **Độ tương phản (WCAG AA):** Panel dùng token `@tradiemate/ui` đã đạt AA (≥ 4.5:1 text thường, 3:1 chữ lớn/thành phần). Không thêm màu literal.
- **Touch target:** nút Create/Publish và hàng site ≥ `44x44px` (ưu tiên `48x48px` theo DS v2).
- **Lỗi & trạng thái:** build status (queued/building/live/failed) và lỗi `PLAN_REQUIRED`/`CORE_UNREACHABLE`/`TEMPLATE_REQUIRED` hiển thị bằng **text + nhãn trạng thái**, không chỉ bằng màu. Mã lỗi API luôn kèm `reason` người đọc được; `TEMPLATE_REQUIRED` nêu rõ tên template và giá để tradie hiểu cần mua gì.
- **Giảm chuyển động:** nếu panel có bất kỳ animation (spinner build) → tôn trọng `@media (prefers-reduced-motion: reduce)`.

> **Lưu ý:** Panel ở init là "shell chứng minh wiring", không phải màn hình sản phẩm. Màn hình sản phẩm thật vẫn cần UI ADR riêng với audit A11y đầy đủ.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)

Theo build order 8 bước trong spec (một PR/bước, done khi check của bước đó xanh trong CI; bước 3 chạy song song được với 2–5):

- [ ] `npm install` ở gốc cài cả 5 app như workspaces; `npm run dev:business` khởi động api + panel + worker.
- [ ] `tradie-mate-business/db` migrate Postgres sạch với **9 bảng** đầu và **seed 3 template free**.
- [ ] API trả `GET /health`; từ chối request không có core session hợp lệ (401).
- [ ] Event `entitlements.changed` đã ký từ core worker vào được `entitlements_cache`; event lặp hoặc version cũ hơn → không đổi gì.
- [ ] Flag `website` bật: `POST /sites/:id/publish` build **từ template** bằng Astro, upload R2, mở được trên `<slug>.<site domain>` ở staging.
- [ ] Flag tắt → 403 `PLAN_REQUIRED`; cache stale + core không trả lời → 503 `CORE_UNREACHABLE`; cả hai kèm `reason`.
- [ ] Đổi template giữ **nguyên mọi content**; đổi ngược lại khôi phục layout.
- [ ] Publish với template trả phí org chưa mua → 403 `TEMPLATE_REQUIRED`.
- [ ] Panel hiện một trang, signin qua core, liệt kê site của org.
- [ ] Lint boundaries xanh cho thư mục đã đổi tên; type-check + test xanh ở mọi app.
- [ ] CI chỉ deploy app business khi chỉ `tradie-mate-business/**` thay đổi.
- [ ] Type-check / Lint / Vitest cho mọi workspace bị ảnh hưởng (api, worker, db, sites, panel) + `tradie-mate-api` nếu chạm 2 thay đổi auth.
- [ ] *(Panel chạm web + có Playwright MCP)* Chụp Accessibility Tree bằng `browser_snapshot` của trang `/sites` để xác minh ARIA roles, labels, heading hierarchy trước khi báo hoàn thành. Lưu ý: browser MCP chỉ mở URL public hoặc localhost đã thêm vào Settings → Browser → Local preview origins.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED` (lần 2 — đã duyệt phần Templates)
- **Người duyệt:** `Khang Vo`
- **Ngày duyệt:** `2026-11-29`
- **Ghi chú / Điều kiện kèm theo:**
  - Lần 1 (2026-11-29, APPROVED): chốt Q1 Fastify=yes, Q2 event hook sang API=ok, Q4 Postgres=Neon AU, Q6 một site/org; Q3 hosting chưa quyết; Q5 domain placeholder.
  - **Lần 2 (chờ duyệt):** spec thêm **Templates từ ngày đầu** — site-schema **v2** (tách layout/content), bảng `templates` thứ 9 (global), `sites.template_id`, 2 route (`GET /v1/templates`, `PUT /v1/sites/:id/template`), mã lỗi `TEMPLATE_REQUIRED`, seed 3 template free. Bước 1 đã code theo spec cũ (8 bảng, schema v1) cần align sau khi duyệt.
