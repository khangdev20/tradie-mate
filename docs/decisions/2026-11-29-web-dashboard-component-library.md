# ADR: UI component set for the "Site*" web dashboard (the tradie's website management portal)

## Metadata
- **Date created:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web`
- **Related spec:** N/A. Design source: the 19 artboards `design/Site*.dc.html` (Website overview). Related: [the website component set ADR](./2026-11-28-web-ui-component-library.md) (the marketing set `src/components/ds`), and `design/design-rules.json` v2.2.

---

## 1. Context & Problem to solve
- `design/` has a cluster of **19 new artboards** prefixed `Site*` (1440px, except `SiteIntro`/`SiteSms`/`SiteTrack` at 390px). This is a separate **web dashboard** — the portal where a tradie manages their website + their business: Overview, Enquiries, Customers, Schedule, Payments, Reviews, Traffic, Edit site, Domain, Team, Reports, Integrations, Settings, Plan and billing, Templates, Published.
- **Nothing is built yet:** no routes, no components. `tradie-mate-web/src/components/ds` currently serves only the **marketing** pages (Landing, Find, Join…): it has no app shell (fixed sidebar), data table, or large chart.
- Patterns repeat across every `Site*` artboard (having read `SiteDashboard`, `SiteTraffic`, `SiteCustomers`):
  - **App shell:** a 248px `<aside>` on a `#F3F2EE` background + a scrolling `<main>`, padding 44/56.
  - **Sidebar:** 34px logo, a workspace switcher (square avatar + name + "3 people" + chevron), nav grouped with section labels (`RUN THE BUSINESS` / `WEBSITE` / `BUSINESS`), each item 40px, 20px icon + label, a numeric badge (green) or an 8px dot (orange) on the right, the active item on a white background + ink/500 text, and finally "Back to the app".
  - **Page header:** h1 32/600 ls-0.8 + a status line (dot + text) or lead, with a right-hand button cluster (View site / Edit site).
  - **Card** `#F3F2EE` r16 p24; **cap** (eyebrow) 12/600 ls-1 green; **dotted-leader row** (label … value); **segmented** 3-part control; **filter chip** with a count; **search input** 44h with an icon; **data table** (header row + selectable 56h rows, numeric columns right-aligned) + **detail panel** 340px; **bar chart** SVG (green bars, dashed grid, axis labels); **switch** 44x26; **status dot** 8px (green/orange/red); **input/textarea/label**; **pill** on a white background.

### Constraints
- Colour/typography/radius follow `design/design-rules.json` (`colors.core` + the `web` section). The dashboard is light-only like the rest of the current web.
- No gradients, no new box-shadow, status = dot + text, touch ≥ 44px — per `rules[]`.
- Must be **real React/Next.js** (JSX components, not raw HTML rendering), exactly as the user stated for Landing.

---

## 2. Proposed approach & Trade-offs

### Option A (Chosen): Add a `src/components/dash/` directory reusing the `--tm-*` tokens, without touching the marketing `ds/`
- **Technical description:**
  - **Tokens:** reuse the whole `--tm-*` set in `globals.css` (already matching design-rules). The dashboard only needs a few values that aren't present: the sidebar background = `fill` (#F3F2EE) already exists; the section-label colour `#8A877E` and the sidebar hover `#EAE8E1` — add two tokens `--tm-sidebar-label`, `--tm-sidebar-hover` if there's no equivalent value.
  - **New components (React, Tailwind + tokens):**
    - `AppShell`, `Sidebar`, `SidebarNavGroup`, `SidebarNavItem` (badge/dot/active), `WorkspaceSwitcher`, `BackToApp`.
    - `PageHeader` (title + status + lead + actions slot).
    - `DataTable` (`TableHeader`, selectable `TableRow`, numeric columns right-aligned), `DetailPanel`.
    - `BarChart` (SVG, server-renderable; only the period-change part needs `'use client'`), `DottedLeaderRow` (reusing the `PriceLine` idea), `Segmented`, `FilterChipCount`, `DashCard`, `Eyebrow` (cap), `SearchInput`, `Switch`, `DashInput`/`DashTextarea`/`DashField`.
  - **Reused from `ds/`:** `Button` (mapping bp/bs/bo → primary/secondary/outline), `StatusDot`/`StatusText`, `Avatar`, `Icon` + `icons.ts` (adding the missing icons: grid/analytics, domain-globe, puzzle/integration, chart-bars…), `Card` where it fits.
  - **Only components + 1 dev catalog page** `/dash-design` (noindex, `notFound()` in production) for UI review. **Not** building the 19 feature routes in this ADR — that is later work, one page at a time.
  - Server Components by default; only `Sidebar` (active by path), `Segmented`, `FilterChip`, `DataTable` (row selection), `WorkspaceSwitcher`, `BarChart` (period change) are `'use client'`.
- **Advantages:** doesn't touch the running marketing DS; shared tokens keep it consistent; `dash/` is clearly separated by app-shell context.
- **Disadvantages / Trade-offs:** there are two component directories (`ds/` marketing + `dash/` app shell); a few icons have to be added to `icons.ts`.
- **Risks & mitigations:** component name collisions between the two directories → name clearly (`DashCard` vs `Card`) or reuse directly; note it in the barrel.

### Option B (considered): cram the dashboard into the existing `ds/`
- **Why not chosen:** `ds/` is the marketing set (Section/Hero/FeatureCard…); mixing the app shell in makes the barrel messy and easy to confuse the contexts.

### Option C (considered): render the raw artboard HTML (dangerouslySetInnerHTML)
- **Why not chosen:** the user explicitly asked for "React, not HTML rendering". It loses type-check, next/link, next/image, and reuse.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `<aside>` for the sidebar; `<nav aria-label="Business">` with the groups as `<ul>`/`<li>`; nav items are `next/link`, the active item has `aria-current="page"`.
- `<main id="main">` with one `<h1>` per page (PageHeader). Sections within a page use `<h2>`/`<h3>`.
- `DataTable`: use a semantic `<table>` (`<thead>/<th scope="col">`, `<tbody>/<tr>`), with selectable rows as `<button>`/`<a>` with `aria-current` or `aria-selected`; not relying on a grey background alone.
- The numeric badge and status dot always come with text for the screen reader (e.g. "Enquiries, 3 new"); decorative icons are `aria-hidden`.
- The SVG `BarChart` has `role="img"` + an `aria-label` summary; the figures are also present in the text table beside it.
- `WorkspaceSwitcher` is a `<button aria-haspopup aria-expanded>`.

### 3.2. Keyboard & Navigation
- `:focus-visible` ring, 2px `--tm-cta`, offset 2, on every nav item, button, table row, chip, segment.
- Segmented/FilterChip follow WAI-ARIA (radiogroup/roving, or toggle button `aria-pressed`).
- WorkspaceSwitcher dropdown: focus trap when open, `Escape` closes and returns focus; table rows are navigated by Tab in DOM order.
- Skip link "Skip to content" → `#main`.

### 3.3. Visual, Cognitive & Motor
- Colours come from `--tm-*` (reaching AA as measured in the earlier web ADR). Note `#8A877E` (section-label) on the `fill` background is only ~3.1:1 — **use it only for small uppercase group labels that carry no essential content**, or replace it with `--tm-muted` (#605E58) to reach AA. Settle this while coding: prefer `muted`.
- Status (overdue/owing/attention) is always dot + text, not colour alone. Orange uses `warn-text`/`warn-dot`, red `danger-text`/`danger-dot`.
- Touch targets: nav items display at 40px but the hit area is raised to ≥44; buttons 48; search 44; switch 44x26 (hit ≥44).
- `prefers-reduced-motion`: the chart doesn't auto-animate; period changes need no motion.
- Responsive: below the `navBreakpoint` (768) the sidebar collapses into a drawer/menu; the table scrolls horizontally or stacks into cards.

---

## 4. Test & Verification Plan
- [ ] `npm run type-check`, `npm run lint`, `npm run build` for `tradie-mate-web`.
- [ ] The `/dash-design` catalog page builds, `notFound()` in production, `robots: noindex`.
- [ ] *(If Playwright MCP + localhost allowed)* open `/dash-design`, `browser_snapshot` to check roles/labels/heading/table semantics; test the sidebar at 390px.
- [ ] Manual keyboard + screen reader testing (note it if not done in the session).

### Follow-up (outside this ADR's scope)
- Build each real `Site*` route with this component set (Overview → `/dashboard`, Customers → `/dashboard/customers`, …).
- Add the missing icons to `icons.ts` (and sync the app if needed).
- Decide the route-group structure (e.g. `src/app/(dash)/dashboard/...`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date approved:** 2026-11-29
- **Notes / Attached conditions:** The user approved in chat ("Approve the ADR, build the components and the catalog page"). Scope: the `src/components/dash/` component set + the dev catalog page `/dash-design`. Do not build the 19 feature routes at this step. Use `--tm-muted` for section labels (drop `#8A877E`, which is below AA).
