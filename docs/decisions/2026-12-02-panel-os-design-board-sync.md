# ADR-0033: Sync the business panel prototype to the OS-style Site* design boards

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `packages/ui` (dash/ds components + tokens), `tradie-mate-business/panel` (prototype UI only). No API, no auth flow, no schema, no new routes.
- **Related spec:** [Business website and panel spec](../specs/2026-11-28-business-website-and-panel.md). The [Panel API skeleton](../specs/2026-12-02-business-panel-api.md) is DRAFT and explicitly out of scope here (UI only, sample data stays).
- **Related decisions:** [ADR-0006 business architecture](2026-11-28-business-website-service-architecture.md), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (§4: finish approved panel work, no new panel pages), [move dash to panel](2026-11-29-move-dashboard-to-business-panel.md), [artboard parity](2026-11-29-dashboard-artboard-parity.md), [shell header/account](2026-11-30-business-panel-shell-header-account.md), [visual hierarchy](2026-11-30-business-panel-visual-hierarchy.md), [Puck editor](2026-11-29-site-editor-puck.md), [template packs](2026-12-01-puck-editor-template-packs.md), [web sign-in DS](2026-12-01-web-sign-in-design-system.md).
- **Design source:** `docs/design/Site*.dc.html` (read directly), grouped by `docs/design/canvas.json` ("Control panel (separate service)" row y=22404, Insights tabs + digest y=23504; "Site builder" row y=19644).

---

## 1. Context & Problem to Solve

The panel prototype (27 routes under `tradie-mate-business/panel`) was built against an earlier revision of the Site* boards: a "comfortable" shell — 248px sidebar, 44px nav rows, 32px page h1 in the body, 16px-radius cards, 38–56px controls, green uppercase eyebrows, torn-paper receipt panels.

The boards have since been revised. **17 control-panel boards now use an OS-style compact shell**, and the interactive ones carry an explicit CSS override layer (`.body .btn`, `.body .in`, `.body [style*="font-size:…"]`, …) that compresses the old comfortable content into the new geometry. The builder and customer-facing boards (Templates*, Editor, Domain, Published, Intro, Sms, Track, Digest) **keep the comfortable style** — they have no OS override layer.

Target OS geometry (from `SiteDashboard.dc.html` base CSS, shared by all 17):

| Zone | Board value |
| --- | --- |
| Sidebar | 224px, `#EFEEE9`, right border `#E1DFD8`; brand 24px logo + 14px "TradieMate"; org row 40px (24px avatar `#2F5D8A`, name 13px/500, meta 11px, chevron) linking to Settings; group labels 11px/600 sentence case; nav rows 30px, radius 6, 13px, icon 16px; hover `#E6E5DF`; active `#DDDCD5` + green icon; counts = plain 12px text; attention dot 7px `#B26F12`; "Back to the app" pinned bottom |
| Toolbar | 52px, white, bottom border `#E4E3DE`; h1 15px/600; search 28px × 220px radius 6 border `#D6D4CC`; buttons 28px radius 6 13px/500 (primary `#2E6B45`); small buttons 24px; segmented 24px buttons on `#E7E6E0` |
| Body | canvas `#F6F5F2`, padding 20px 24px |
| Groups | white, border `#E4E3DE`, radius 10; header 40px 13px/600; table head 30px 12px `#6B6962` on `#FBFAF8`; rows min 40px 13px, separators `#EEEDE8`, hover `#F8F7F4`, selected `#EEF4F0` |
| Tags | 20px pill radius 10, 12px/500 + 6px dot: green `#E6F0E9`/`#1F3D2B`, amber `#FAF0DC`/`#7A4A06`, red `#FCEBEB`/`#A32B2A`, neutral `#EEEDE8`/`#4A4842` |
| Stats | label 12px muted, value 22px/600 −0.4px, sub 12px muted, hairline dividers |
| Compression table | inputs 48→30px, buttons 38/48→28px, chips→24px radius 6 white+border (on `#E1E0DA`), cards radius 16/20→10 + padding 16, cap/eyebrow→11px `#6B6962` (not green), h2/h3→14px, figures 64→28 / 48→26 / 40→24 / 32→22 / 24→20 / 20→16 / 16→14 / 14→13px, torn-paper edges hidden, rows 44px |
| Touch | `@media (pointer:coarse)` → buttons, seg, nav, rows, inputs min-height 44px |

Constraints: UI only — keep sample data in `src/app/dashboard/_data/*.ts` (and existing local consts), add no fetch/network code, no endpoints, no auth changes; keep existing routes; **no new pages** (ADR-0015 §4); use `--tm-*` tokens and shared `packages/ui` components, no hard-coded hex; visible focus, labels, 44px touch targets at mobile widths, reduced motion. `packages/ui` is consumed via `dist/` (tsc build) and its `ds/Button`, `ds/Icon`, `dash/Controls` (Segmented, DashInput) are also used by the **web sign-in pages** (approved ADR-0019 web sign-in) — those must not change appearance.

## 2. Proposed Options & Trade-offs

### Option A (Proposed): One shared design system, two densities — OS layer scoped to the control-panel routes

1. **Tokens (`packages/ui/src/styles/tokens.css`)** — add the board palette as new `--tm-os-*` tokens (+ `@theme` mappings, radii 6/10). Existing `--tm-*` values stay untouched, so web sign-in and the comfortable builder screens keep their approved look. No hex outside token files.
2. **Structural React changes (panel-only `dash/*`):**
   - `Sidebar`/`DashLayout` gain an OS variant: 224px sidebar with org row (link to `/dashboard/settings`, per boards), sentence-case group labels, plain counts, bottom "Back to the app"; OS canvas/main column.
   - `DashboardShell` picks density **by route**: OS for the 17 control-panel routes; comfortable (today's shell) for builder/mockup routes (`templates*`, `domain`, `published`, `intro`, `sms`, `track`, `digest`). Nav items/groups unchanged.
   - `PageHeader`/`DashboardPage` in OS mode render the **52px toolbar** (sticky top of the scroll column: h1 15px + right actions/search/segmented) and a body wrapper with 20px 24px padding. Server-renderable, no portals. `width="phone"|"digest"` stays comfortable.
   - **Account/sign-out placement:** the OS boards have no header account menu — the org row links to Settings. The real `signOut()` (panel-session, unchanged) moves from the shell `AccountMenu` to the Settings → Security "This computer" current-session row. `AccountMenu` itself stays for non-dashboard routes and the comfortable shell. This supersedes the *placement* chosen in the shell-header ADR; the auth flow is identical. Notice strip (`role="alert"`) kept under the toolbar.
3. **Scoped CSS compression layer (`packages/ui/src/styles/os.css`, exported as `@tradiemate/ui/os.css`)** — plain CSS under a `.tm-os` root class (set by the OS shell) that compresses the shared components exactly like the boards' own override layer: buttons 28/24px, inputs 30px, segmented 24px, chips 24px, cards radius 10/padding 16, cap 11px muted, tags 20px, table th/rows, h2/h3 14px, touch bump to 44px on coarse pointers. Shared components get small stable marker classes (e.g. `tm-btn`, `tm-card`, `tm-input`) for reliable targeting. Unlayered CSS wins over Tailwind utilities; outside `.tm-os` the layer is inert → **web and builder screens unaffected**.
4. **Per-screen passes (one screen at a time, board dump open):** apply each board's toolbar action set, convert page-level arbitrary sizes per the compression table, align labels/sections with the board, replace `TornPanel` with plain cards on OS screens (boards hide the torn edges).
   - **Overview (`/dashboard`) is a content rebuild**: board = date line + 4-stat band (Paid this month / Owed to you / Next 30 days / Keep for BAS) + Today list (6 rows: time, job·suburb, person, status tag) + Your website (3 rows) + Needs you (5 icon-chip rows) + Recent payments (3 rows); toolbar search + New job. The current photo hero, live-job dark card, Recent work photos and payment toast are removed. New sample data goes to `_data/overview.ts`; existing `_data` files stay.
   - Other OS screens (enquiries, quotes, schedule, customers, payments, reviews, traffic, insights ×4, team, reports, integrations, settings, plan) already match board *content* from the earlier parity ADRs; they get the toolbar + compression + label verification pass.
5. **Builder/customer boards — parity check only:** templates (+store/preview/buy), domain, published, intro, sms, track, digest keep the comfortable shell and geometry; fix only clear divergences found against the boards. Known accepted gap: comfortable nav rows stay ≥44px (a11y) where the board shows 37px on desktop.
6. **SiteEditor — chrome-level parity only, Puck stays** (approved Puck ADRs; replacing the engine is out of scope for a UI sync). Sync the custom toolbar to the board's 64px header (Overview back link, "Dave's Plumbing", save status, device segmented, Preview, Publish) and panel colours/geometry via tokens + Puck overrides/CSS. **Documented gap:** the board depicts a bespoke section-list + inspector editor; Puck's block/fields model differs structurally. No engine change.
7. **Panel tooling + token hygiene:** add `lint` (eslint flat config mirroring web) and `build` (`next build`) scripts to the panel (none exist today). Map the hard-coded hex in `globals.css` panel-shell vars (`--base`, `--cta`, `--border`, … used by `sites`, session gate, editor toolbar) to `--tm-*` tokens where values match; no intended visual change.

**Advantages:** single shared component set; board geometry reproduced faithfully (the CSS layer mirrors the boards' own method); zero impact on web sign-in and builder screens; routes, sample data, auth untouched; per-screen work is incremental and verifiable.

**Disadvantages / trade-offs:** two densities coexist in `packages/ui` (complexity); the CSS override layer must be kept in sync with component marker classes; Overview loses its photo-rich hero (board intent).

**Risks & mitigations:**
- *Override layer leaks into comfortable screens* → scoped strictly under `.tm-os`, which only the OS shell renders; verify builder routes + web sign-in after the change.
- *Tailwind `!important` utilities beat the layer* → remove/convert those utilities during each screen pass.
- *`packages/ui` dist stale* → rebuild the package before panel type-check/build; verify web still green.
- *Sign-out harder to find* → Settings current-session row keeps a labelled, ≥44px sign-out button; org row is a named link.

### Option B: Bespoke OS components per screen (replace dash set)
Full control per board, but duplicates the design system, breaks the shared-component ADRs, and risks inconsistent keyboard/status behaviour. **Not chosen.**

### Option C: CSS-only reskin, no structural change
Cannot move the h1/actions into a 52px toolbar or the org row into the sidebar — the boards require those structural moves. **Not chosen.**

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1 Semantics & Screen Reader
- Keep `<aside>`/`<nav aria-label>`/`<main>`/`<header>`; one `<h1>` per page, now in the toolbar; heading order h1→h2 (14px group headers)→h3 without skips.
- `aria-current="page"` on active nav and Insights tabs; counts keep screen-reader context; attention dot keeps its sr-only "needs attention" text; tags remain dot **+ text** (never colour alone).
- Org row = link with accessible name ("Dave's Plumbing, 3 people · Brisbane — business settings"); search input keeps its label; segmented stays `role="radiogroup"` with arrow-key support; switches keep `role="switch"` + `aria-checked`; tables keep caption/`scope`; native purchase dialog keeps its modal semantics.
- Sign-out button named with device context ("Sign out of this computer"); notice strip keeps `role="alert"`.

### 3.2 Keyboard & Navigation
- Board focus style everywhere: `:focus-visible { outline: 2px solid #2E6B45; outline-offset: 2px }` (token `--tm-cta`), including nav, toolbar actions, rows and inputs; skip-to-content link retained.
- Focus order follows reading order; sticky toolbar does not trap focus; mobile Menu toggle keeps `aria-expanded`/`aria-controls`; tab/segmented arrow-key behaviour unchanged; dialogs keep Escape + focus return.

### 3.3 Visual, Cognitive & Motor
- **Contrast (computed):** body ink 12.35:1; muted `#6B6962` on canvas 5.04:1 / white 5.49:1; tag texts 6.6–10.2:1; white on CTA 6.35:1; seg text 7.31:1 — all pass AA.
- **Two AA-driven deviations from board hex (documented):** group labels `#85827A` on `#EFEEE9` = 3.30:1 (fails 4.5:1 for 11px text) → use `--tm-muted` `#605E58` (5.58:1). Input placeholder `#8A877E` on white = 3.59:1 → use `#6B6962` (5.49:1). Decorative chevron `#8A877E` (3.09:1) meets the 3:1 non-text minimum and stays.
- **Touch targets:** compact 24–30px controls apply to fine pointers only; `pointer:coarse` and mobile widths raise every interactive target (buttons, seg, nav, rows, inputs, chips, icon buttons) to ≥44px, matching the boards' media query and the task requirement.
- **Reduced motion:** no new animation; existing global `prefers-reduced-motion` kill-switch and `motion-reduce` classes retained.
- State/error never colour-only: tags, status text and notes always carry words.

## 4. Verification Plan
- [x] `npm run build` + `npm run type-check` in `packages/ui` (panel consumes dist).
- [x] Panel: `npm run type-check`, `npm run lint` (new script), `npm run build` (new script) — all 34 routes still emitted, no new routes. Lint: 0 errors, 3 pre-existing warnings (mount-time session/editor sync; `react-hooks/set-state-in-effect` downgraded to warn for `panel-session.tsx` and `edit-site/Editor.tsx` only, behaviour unchanged).
- [x] Web regression guard: `npm run type-check`, `npm run lint`, `npm run build` in `tradie-mate-web` — all pass; sign-in components unchanged outside `.tm-os`.
- [x] Per-screen comparison against the board dumps (toolbar, groups, rows, tags, sizes); keyboard semantics preserved (focus-visible rings, radiogroup arrow keys, tab lists, dialog behaviour); coarse-pointer/mobile-width 44px targets via `os.css` media rules + `pointer-coarse`/`max-md` classes.
- [x] Grep guard: no new hard-coded hex outside token files (pre-existing pack-theme `var(--st-*, #…)` fallbacks in `blocks.tsx` untouched); no `fetch(`/axios/new endpoints added; `_data/*.ts` intact and extended (overview, quotes, insights, reports, integrations, plan).
- [ ] Playwright MCP `browser_snapshot` is **not available** in this environment (no browser tooling); accessibility verified structurally (roles/labels/headings in code) — recorded as a verification gap. Visual spot-check in a browser is recommended before sign-off.
- [x] No git commit (per task instruction).

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (repo owner)
- **Date approved:** 2026-12-02
- **Notes / Attached conditions:** Approved in chat ("Approve, implement as proposed"). Full Option A scope: OS foundation + 17 control-panel screens, Overview rebuild, builder parity check, Puck editor chrome only, sign-out relocated to Settings, panel lint/build scripts. UI only; no API/auth/route changes; no git commit.

---

## Appendix A — Board ↔ route mapping (canvas.json groups)

**OS sync (17 boards → 17 existing routes):** SiteDashboard→`/dashboard` (rebuild), SiteEnquiries→`/dashboard/enquiries`, SiteQuotes→`/dashboard/quotes`, SiteSchedule→`/dashboard/schedule`, SiteCustomers→`/dashboard/customers`, SitePayments→`/dashboard/payments`, SiteReviews→`/dashboard/reviews`, SiteTraffic→`/dashboard/traffic`, SiteInsights→`/dashboard/insights`, SiteInsightsLeads→`/dashboard/insights/leads`, SiteInsightsCrew→`/dashboard/insights/crew`, SiteInsightsRepeat→`/dashboard/insights/repeat`, SiteTeam→`/dashboard/team`, SiteReports→`/dashboard/reports`, SiteIntegrations→`/dashboard/integrations`, SiteSettings→`/dashboard/settings`, SitePlan→`/dashboard/plan`.

**Comfortable parity check (10 boards → existing routes):** SiteTemplates→`/dashboard/templates`, SiteTemplateStore→`…/templates/store`, SiteTemplatePreview→`…/templates/preview`, SiteTemplateBuy→`…/templates/buy`, SiteDomain→`/dashboard/domain`, SitePublished→`/dashboard/published`, SiteIntro→`/dashboard/intro`, SiteSms→`/dashboard/sms`, SiteTrack→`/dashboard/track`, SiteDigest→`/dashboard/digest`. SiteEditor→`/edit-site` (chrome-level only, Puck stays).

**Skipped boards:** `SiteIntroDark` (dark variant; panel is light-only and has no dark route — adding one would be new behaviour, not sync). Non-Site boards (SignIn, app screens, customer web pages) are out of scope. Routes without boards (`/sites`, `/site-preview`, `/sign-in` redirect) stay untouched.

## Appendix B — Known design-vs-code gaps to report at completion
1. SiteEditor inspector model (bespoke section editor in board vs approved Puck engine). Chrome synced: one 64px header (Overview back, business name, save status, Preview, Puck publish action) + Puck palette remapped to `--tm-*`. The template select and 8-page tabs stay in the header (approved packs feature; board shows a Computer/Phone device seg instead — Puck keeps its own viewport controls). Puck sidebar width is its default, not the board's 296px.
2. Comfortable nav row height 44px (a11y) vs 37px in builder boards; builder shell keeps the header account menu (approved shell-header ADR) where builder boards show a sidebar org card.
3. Group-label and placeholder colours darkened for WCAG AA (see §3.3).
4. OS shell has no account menu (boards); sign-out relocated to Settings current-session row ("This one" marker kept, labelled Sign out button added).
5. SiteIntroDark skipped (no dark mode in panel).
6. Template picker: board shows 3 free starters (Clean / Photo first / Local services) with descriptions; code keeps the approved 12 trade packs (packs ADRs), which have no description field. Added the board's store strip ("More templates in the template store, from A$9 one-off…" + Browse templates link); the board's "5 more" count is not reproduced because the pack set differs. Tier pills and "{trade} · 8 pages" sub-lines remain (approved packs UI).
7. TrackingMap aria-label keeps "Illustrated map…" (board: "Map…") so screen-reader users know it is not a live map.
8. Enquiry list avatars render 28px round (board's compression layer produces a 44×30px oval artifact; not reproduced).
9. Payments/Team status cells use plain dot + text per board (`.st`), while Overview/Schedule rows use tinted `.tg` tags — both vocabularies exist in the boards and are matched per screen.