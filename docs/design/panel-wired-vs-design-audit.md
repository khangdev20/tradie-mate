# Panel wired vs design audit

**Date:** 2026-12-05  
**Scope:** UI-only parity for screens wired under ADR-0039 / ADR-0042. No data, API, adapter logic, or behaviour change.  
**Ground truth order:** (1) `docs/design/Site*.dc.html`, (2) pre-wiring `git show 3a9ca77:<path>` + today’s unwired screens (team, plan, integrations, settings), (3) `@tradiemate/ui` tokens / OS rules.

## Method

- Diffed each wired file against `3a9ca77`.
- Skimmed matching Site boards for shell, stats, filters, tables/cards, empty copy.
- Compared class patterns to unwired `TeamDirectory` / `PlanBoard` (`DashboardPage`, `DashCard`, `Eyebrow`, `Segmented`, `tm-*` / `tm-os-*`).
- Elements removed for no API source are listed under **Keep removed**; only layout reflow / shared chrome is in scope to fix.

**Dark mode:** OS control-panel boards have no `Site*Dark` counterparts (only `SiteIntroDark`). The Panel shell has no colour-scheme toggle. Treat dark as **N/A** for this sync unless a later decision adds it.

**Screenshot method (planned after approval):** local Panel on `:4200` with Playwright at 1440 and 390. Prefer a signed-in session against the local Business API; if unavailable, render each screen with the existing Vitest/RTL fixtures + a static Playwright capture page and record that in the report.

---

## Shared issues (states, load-more, format, tokens)

### `components/states.tsx`
- Uses comfortable-shell `panel-msg` / `panel-h1` / `panel-btn` plus many `style={{...}}` (fontSize, margins). On OS screens this reads as a foreign card: wrong radius, type scale, and button chrome vs `DashCard` / `Button` / `tm-os-*` used by Team/Plan/Reports.
- Loading skeleton is generic 4 bars, not layout-shaped (no StatBand / table / inbox mimic). Pulse uses `motion-safe:animate-pulse` (good) but width via inline style.
- Empty / Error / Forbidden / PlanMissing / Stale are inconsistent with per-screen ad-hoc `<p role="status">` empties (Customers, Reviews, Enquiries, Quotes).
- **Fix direction:** restyle shared states with OS tokens (`rounded-tm-os-card`, `border-tm-os-line`, `text-[13px]`, `Button` from `@tradiemate/ui`), drop inline styles, keep a11y roles. Optional layout-aware skeleton props later per screen — start with one consistent card.

### `components/load-more.tsx`
- Placement/style mostly fine (`mt-3`, 13px muted, `Button` sm secondary).
- Copy: `"Showing N loaded customers"` is awkward vs design/footer tone (`Showing 7 of 41`). Prefer `Showing N` / `Showing N of T` without “loaded”.
- Used on Customers, Payments, Quotes, Reviews, Enquiries, History — good centralisation; screens that still hand-roll count text should switch here.

### Money / badges
- Adapters mostly use `formatAUD` / `formatAUDCompact`. **Customers** still formats with `` `$${(cents/100).toLocaleString(...)}` `` and bare `$` spent — diverges from `$1,234.00` AUD and from Payments/Reports.
- Status chips: Payments `PlainStatus` + `StatusDot` OK; Enquiries lost `FilterChipCount` (counts + chip chrome) for ad-hoc `rounded-full` pills.
- Positive/negative comparison notes: Reports map uses `warning` (amber) instead of pre-wiring `down` → `text-tm-danger-text`; note size drifted `13px` → `12px` on Reports tiles.

### Tokens / ad-hoc
- Widespread `text-[12px]` / `text-[13px]` / `rounded-[14px]` / `mt-[22px]` — many already match pre-wiring boards; only replace where a token/`text-tm-small` equivalent exists and unwired screens already use it. Do **not** invent a new visual language.
- Do not edit `packages/ui` unless a token is broken for all screens; stop and ask.

---

## Per-screen diffs

### Overview (`dashboard/page.tsx` · `SiteDashboard.dc.html`)
- **Header:** Toolbar/actions match (search + New job). Missing date line (`overviewDateLine` / board “Today is …”) under toolbar.
- **Metric tiles:** Still `StatBand`; OK. When manager has no money, tiles can be empty → grid starts without top band (reflow OK if date line + content remain).
- **Layout:** “Your website” moved from left column (under Today) to right column; lost **Edit site** action beside Traffic. Board + pre-wiring: website under Today with Edit + Traffic.
- **Today / Needs you / Payments:** Structure and `Group`/`Tag`/`CHIP` classes largely intact; empty rows added (good). Payment meta separator drifted (`·` spacing vs `ml-2`).
- **Loading/error:** Shared `LoadingState`/`ErrorState` (foreign chrome — shared fix).
- **Keep removed:** N/A for content already API-backed; do not invent forecast “money out”.
- **Reflow:** When `money` null (manager), omit Recent payments entirely (already done) — keep right column without empty card.

### Customers (`CustomerDirectory.tsx` · `SiteCustomers.dc.html`)
- **Header / filters:** `DashboardPage` + `Segmented` OK. **Owing** removed from Segmented options; replaced by separate `Button` toggle — looks unlike chip/segment pattern on Team/board. Counts on Segmented now only over loaded page (copy warns — OK).
- **Table:** Columns reorder when money hidden (good). Lost suburb-line **Owing** warn text (balance was inline under name); Owing is now a column for owners — reflow OK if column present. Ad-hoc `$` formatting (see shared).
- **Detail:** History + notes + confirm are ADR-0042 restores — keep. Loading/empty inside History use shared states / plain `<p>`.
- **Empty/load-more:** Empty is plain muted `<p>`; LoadMore under table.
- **Keep removed:** Export/Add stay `SampleAction`.
- **Reflow:** Manager without money columns — table already drops columns; ensure `min-w-[540px]` still sensible so 390 doesn’t force page-level horizontal scroll (TableScroll should contain it).

### Payments (`payments/page.tsx` + `PaymentTables.tsx` · `SitePayments.dc.html`)
- **Metric tiles:** Same `DashCard` dl grid as pre-wiring; good match to Plan/Reports metric cards.
- **Segmented:** Invoices / Payouts intact; Sample data tag on payouts (correct).
- **Table:** Layout classes largely same; Draft “Send” `SampleAction` removed (no API) — action cell empty for drafts → avoid orphan column content (null is fine).
- **Footer:** Lost “Showing 7 of 41… fee…” and “Fees this month” (no API / intentionally removed). Replaced by `LoadMore` — reflow: LoadMore alone under table, no empty fee strip.
- **Lost Xero sync** status line (no API) — do not re-add; keep header row without orphan status.
- **Loading/error:** shared states.
- **Keep removed:** fee footer, Xero line, Draft Send, inventing Next payout detail beyond API.

### Reports (`reports/page.tsx` · `SiteReports.dc.html`)
- **Header:** Period `Segmented` now interactive (good); lead copy intact.
- **Metric tiles:** Same DashCard grid; note tone/size drift (`12px`, `warning` vs danger for down).
- **Chart:** Label “Ex GST” vs board/pre-wiring “Last 13 weeks, GST included” — copy is ADR-0042-correct; keep words, match type weight/placement to pre-wiring muted 13px.
- **By person:** Lost horizontal share bars; now `LeaderRow` inside a card, and only for owners. Board had bars — restoring bars needs share % from data (available via revenue ratios). Prefer restoring bar UI from `3a9ca77` using real `byProfile` amounts (presentation only).
- **BAS:** Eyebrow/LeaderRow card OK; extra guide copy required by ADR — keep; type should stay 12–13px muted.
- **Empty:** No dedicated empty for zero metrics beyond conditional sections.
- **Keep removed:** N/A.

### Quotes (`quotes/page.tsx` · `SiteQuotes.dc.html`)
- **Header:** actions intact.
- **Metrics:** `MetricCards` kept; lost coloured `noteTone` spans (up/down) — notes may render untoned.
- **Layout:** Pre-wiring 3-column (`unopened | opened | won+lost side`) → current 2-column stacks + separate “Won this month” card grid above. Board expects compact side rail for won/lost reasons.
- **Keep removed:** “Fast replies win”, “Why you lost” (ADR-0042). Reflow: do not leave empty third column — current 2-col is correct direction; polish spacing (`mt-[22px]`, `gap-[18px]`, card radius) to match remaining board cards (`rounded-tm-card` / hairline) instead of ad-hoc `rounded-[14px]` where token exists.
- **Won this month:** New card grid vs pre-wiring dashed LeaderRows in a single metric card — diverge from design; prefer pre-wiring single `tm-metric` card list if data shape allows (presentation).
- **Load more / empty:** plain `<p>` empties; LoadMore after grids.

### Reviews (`ReviewBoard.tsx` · `SiteReviews.dc.html`)
- **Header / filters:** Segmented lost per-tradie filter chips from sample names; “By tradie” list under summary is the ADR restore — OK. Ensure Segmented still matches Team spacing (`mt-5 w-fit` patterns).
- **Keep removed:** “Ask automatically” `DashSwitch` card — do not re-add; ensure left column is only rating card (no empty second card slot). Pre-wiring had 2-card top grid — now one card; reflow to single column / full width as design would without auto-ask.
- **List cards:** structure close; empty = plain `<p>`.
- **Inline style:** distribution bar width `style={{ width }}` — allowed as dynamic; keep.
- **Load more:** present.

### Schedule (`ScheduleBoard.tsx` · `SiteSchedule.dc.html`)
- **Toolbar:** Day/Week Segmented + nav still present; title now live date range (good).
- **Week grid:** Custom cells replaced `ScheduleJobCard` usage in places; licence stripe/text added (ADR) — keep behaviour, align cell padding/type (`text-[12px]`, `rounded-[5px]`, border-l) with board/pre-wiring.
- **Unassigned list:** still list rows; confirm dialog added.
- **Loading/error:** shared states above board — OK after shared restyle.
- **Keep removed:** none critical; do not bring back sample-only chrome.
- **Risk:** largest behavioural surface — **UI-only** edits must not touch assign/confirm/idempotency.

### Enquiries (`EnquiryInbox.tsx` · `SiteEnquiries.dc.html`)
- **Filters:** Pre-wiring/`FilterChipCount` (counts) → ad-hoc full pills without counts. Restore `FilterChipCount` (or equivalent chip) for visual parity; counts can be over loaded page or omitted if unknown — do not invent totals.
- **List rows:** Lost `name · suburb` and `work` line; preview added (API). Reflow: name + preview + status line without empty suburb slot.
- **Detail:** DashCard/Eyebrow pattern still matches comfortable/OS hybrid used pre-wiring.
- **Empty/load-more:** plain empty; LoadMore OK.
- **Keep removed:** suburb (no API), real reply mutations still sample where unwired.

### Traffic (`TrafficReport.tsx` · `SiteTraffic.dc.html`)
- **Header / Segmented:** OK.
- **Hero chart:** Lost green period-change line (no API comparison) → replaced with muted “One bar per day…” — OK; ensure typography matches muted helper, not CTA.
- **What visitors did:** Lost “Became a job” / “Paid online” (no API). Reflow LeaderRows to remaining four without empty rows (already).
- **Bottom summaries:** Lost “Pages they look at” and “What they use” (no API). Only sources remain — **do not leave a 3-col grid with empty cells**; use one section or stretch sources full width.
- **Loading/error:** shared states.

### Domain (`DomainSetup.tsx` · `SiteDomain.dc.html`)
- **Note:** ADR-0039 amendment approved a behavioural rewrite. Visual goal: comfortable builder geometry (not OS compression), stepwise enter → records → status from API.
- **Drift:** Shared Loading/Forbidden/PlanMissing use `panel-*` (same family as Domain page — less clash than on OS screens). Still replace inline styles inside shared states.
- **Keep removed:** fake animated check theatre; never claim live unless API says so.

### `/sites` (`sites/page.tsx`)
- Still comfortable `panel-main` / `panel-table` / `panel-badge` (matches pre-wiring builder language, not OS DashboardPage). Drift is mostly wiring (build column, confirm, LoadingState).
- Align empty/loading with shared states once restyled for panel-* OR keep panel-* local consistency — prefer **one** empty/error look shared with Domain.
- Responsive: table may overflow at 390 — wrap in scroll container without page scroll if needed.

### Templates store (`TemplateCatalog.tsx` · `SiteTemplateStore.dc.html`)
- Filters/grid largely same as pre-wiring; loading/error added; empty still `DashCard col-span-full` (good, no empty grid holes).
- Description line optional — OK.
- Thumbnails: ensure missing thumbnail kinds don’t leave blank broken cards (adapter/UI already).
- Shared LoadingState chrome is the main mismatch on this comfortable screen.

---

## Suggested fix order (commit groups)

1. `style(panel): align shared loading empty error and load-more` — `states.tsx`, `load-more.tsx` (+ tests if selectors change).
2. `style(panel): sync overview customers payments reports` — Wave 2 OS money screens.
3. `style(panel): sync quotes reviews schedule` — Wave 3 OS screens.
4. `style(panel): sync enquiries traffic` — Native website analytics/inbox.
5. `style(panel): sync domain sites templates-store` — Builder/comfortable routes.

After each group: after-screenshots at 1440/390, then `npm run type-check`, `lint`, `test`, `build` in `tradie-mate-business/panel`. Commit only that group’s files.

---

## Screenshot plan

| Shot | Route | Widths | Notes |
| --- | --- | --- | --- |
| Before + after | Each wired screen below | 1440, 390 | Light only (dark N/A) |
| Reference | `/dashboard/team` (unwired) | 1440, 390 | Class/spacing baseline |
| Wired | `/dashboard`, customers, payments, reports, quotes, reviews, schedule, enquiries, traffic, domain, `/sites`, templates/store | 1440, 390 | |

Save under `docs/design/panel-sync/` as `{screen}-before-{w}.png` / `{screen}-after-{w}.png`.

---

## Open design decisions

1. **Customers Owing control:** restore as Segmented option (client filter over loaded rows) vs keep server-side toggle button but restyle to look like a chip beside Segmented? Server-side owing is ADR-0042 behaviour — prefer **visual** chip/segment styling without changing the server filter behaviour.
2. **Reports By person bars:** restore pre-wiring bar UI from revenue share (presentation) or keep LeaderRow-only?
3. **Quotes Won this month:** single metric card (pre-wiring) vs card grid (current)?
4. **Traffic** period-over-period change: leave muted helper forever until API exists?
5. **`/sites`:** stay on `panel-*` comfortable chrome, or eventually move under `DashboardPage` OS shell? Out of scope unless you choose OS.

---

## Remaining differences we expect to leave (unless you say otherwise)

- Any field still without an API source (auto-ask, enquiry suburb, fee footer, Xero, Fast replies, Why you lost, traffic pages/devices, paid-online, etc.).
- Read-only search on Overview.
- SampleAction buttons on unwired actions.
- Dynamic bar widths via inline `style` (charts/distribution).
- Domain behavioural flow differences already approved in ADR-0039.
