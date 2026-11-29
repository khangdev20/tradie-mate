# ADR: Move the dashboard prototype (dash) to tradie-mate-business/panel, and move components/dash into packages/ui

## Metadata
- **Date created:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web` (removes the `(dash)` routes + `components/dash`), `tradie-mate-business/panel` (receives the pages), `packages/ui` (receives the shared component set)
- **Dependencies:** ADR-0006 `2026-11-28-business-website-service-architecture.md` (APPROVED). This ADR **implements** ADR-0006 exactly; it **does not change** it.

---

## 1. Context & Problem to solve
- I (the agent) built 27 control-panel routes under `tradie-mate-web/src/app/(dash)/` and the component set `tradie-mate-web/src/components/dash/`. This **diverges from ADR-0006**: ADR-0006 (APPROVED) settled that the **panel + editor live in `tradie-mate-business/panel`** (its own service, its own DB, sharing auth/entitlement via the outbox), and that the **shared design system lives in `packages/ui`**.
- `tradie-mate-business/panel` is already a real Next.js app (`@tradiemate/business-panel`, Next 16, with `sign-in`, `sites`, `lib/api.ts`, react-query, using `@tradiemate/ui`). It reads data from the core API, uses a Better Auth session, and the panel holds no token.
- The user's proposal: move `(dash)` → `panel`, `components/dash` → `packages/ui`. Keeping it in web would require changing ADR-0006. → **Chose to move** (conforms to ADR-0006 rather than changing it).

### Key technical obstacles to solve (critical)
1. **Different CSS systems.**
   - `components/dash` + `components/ds` use **Tailwind v4 + the `--tm-*` tokens** declared in `tradie-mate-web/src/app/globals.css`.
   - `packages/ui` is currently a **v2 class recipe** (`.btn`, `.btn-p`…) without Tailwind, relying on the host app's globals.css.
   - `panel` currently uses its **own CSS classes** (`panel-btn`, `panel-table`…), no Tailwind.
   - ⇒ Moving `dash/` into `packages/ui` forces a decision: where do the `--tm-*` tokens + Tailwind live so that **both web and panel** can use them.
2. **Prototype vs wired.** My `(dash)` routes are a **static, no-API prototype** (sample data). The real `panel` wires the core API. This ADR keeps the prototype during the move; wiring the API is later work.
3. **Editor.** `(dash)` links to `/edit-site` (Puck) in web. ADR-0006 says "panel + editor". The Puck editor should also move to the panel, but split it into a separate ADR/step so this ADR does not balloon.
4. **Import boundary (ADR-0006):** `packages/*` must not import from any app; the panel only imports `packages/*`. When the `dash/` set moves into `packages/ui` it **must not** depend on anything from `tradie-mate-web`.

---

## 2. Proposed approach & Trade-offs

### Option A (Chosen): Move the shared dash + ds set into `packages/ui`, the pages into `panel`; `packages/ui` carries its own tokens + Tailwind preset
- **Technical description:**
  - **packages/ui:**
    - Create `packages/ui/src/dash/*` = the dashboard component set (Sidebar, DashLayout, WorkspaceSwitcher, PageHeader, DashCard, Controls, DataTable, BarChart, nav…) and the `ds/` pieces that dash depends on (Button, Icon, Status, Card, Form…). These are **Tailwind + `--tm-*` token** components, quite different from the existing v2 class-recipe set.
    - The `--tm-*` tokens + `@theme` + the `tm-grid` utility move into **a single CSS source in `packages/ui`** (e.g. `packages/ui/src/styles/tokens.css`) that is exportable, so web and panel can both `@import` it. Avoid duplicating between the two apps.
    - Keep the old v2 set (`AppButton`…) so the four v2 web pages (`/marketplace`, `/p`, `/track`, `/enterprise`) do not break; mark them deprecated.
    - `packages/ui` needs Tailwind v4 to recognise the classes in its own source (`@source` pointing at `packages/ui` from the app, or ship the built CSS). The approach is settled in section 4.
  - **panel:** enable Tailwind v4 + `@import` the tokens from `packages/ui`; move the 27 `(dash)` routes into `tradie-mate-business/panel/src/app/` (drop the `(dash)` route group, since the panel is itself). The pages import components from `@tradiemate/ui` instead of `@/components/dash`. Keep it a **static prototype** (do not yet replace `lib/api.ts`).
  - **tradie-mate-web:** delete `src/app/(dash)/` and `src/components/dash/`. The `/dash-design` catalog page either moves to the panel or is removed. Web keeps the landing/marketing/customer pages as before.
  - **Puck `/edit-site` + `/site-preview`:** split into a later step (its own ADR) — or move to the panel at the same time; by default this ADR **leaves them in web for now**, with the panel linking to them, to reduce the risk of changing too much at once.
- **Advantages:** conforms to ADR-0006; a single genuinely shared design system; web gets lighter.
- **Disadvantages / Trade-offs:** must set up Tailwind v4 for `packages/ui` + `panel` (panel does not use Tailwind today); `packages/ui` now has **two** systems (the old v2 class recipe + the new dash Tailwind) until the v2 web pages are replaced.
- **Risks & mitigations:**
  - *Tailwind cannot scan the classes in `packages/ui`*: use `@source "../../packages/ui/src"` in each app's CSS, and smoke-test the build immediately.
  - *Duplicated tokens*: put the tokens in **one** file in `packages/ui` that both apps `@import`.
  - *Too large a change at once*: proceed in order — (1) tokens + components into `packages/ui` and have WEB re-import them so it stays green; (2) only then move the pages to the panel; type-check/lint/build at each step.

### Option B (considered): Keep `(dash)` in `tradie-mate-web`, change ADR-0006
- **Description:** write an ADR amending ADR-0006 to allow the panel to live inside web.
- **Why not chosen:** it breaks the core boundary of ADR-0006 (its own service, its own DB, its own deploy, can later be split into its own repo). The panel reads the core API + Better Auth; cramming it into web (which is landing/customer facing) muddles the boundary and the deploy. The user also leaned towards moving it.

### Option C (considered): copy the components to the panel, not through `packages/ui`
- **Why not chosen:** it duplicates the design system between web and panel, which drifts apart over time. ADR-0006 already settled on sharing via `packages/*`.

---

## 3. Pre-Decision Human Accessibility & UX Audit
- The move does not change already-approved UI; the `dash/` set's a11y (semantic tables, `aria-current` nav, dot+text status, focus ring, switch role) is **preserved** when it moves into `packages/ui`.
- The panel already has an a11y foundation (text-based status, tables with `<caption>`/`scope`). After the move, each page still has one `<h1>` (PageHeader) and the sidebar still uses `aria-current`.
- A11y risk when changing the CSS system: if the tokens/Tailwind are not loaded correctly, colours/contrast could be wrong — mitigate by building + checking one page before moving everything.
- No animation added; preserve the components' `prefers-reduced-motion`.

---

## 4. Test & Verification Plan
Proceed in order; each step must be green before the next:
- [ ] **S1 — packages/ui:** add the `dash`+`ds` Tailwind set + `tokens.css`. `npm run type-check -w @tradiemate/ui`. Point web's imports to `@tradiemate/ui` for dash; `tradie-mate-web` type-check/lint/build still green (web temporarily still holds the `(dash)` routes but imports from the package).
- [ ] **S2 — panel:** enable Tailwind v4 + `@import` the tokens; move the 27 routes into `tradie-mate-business/panel`. `npm run type-check` + `next build` for the panel green, with all routes listed.
- [ ] **S3 — web cleanup:** delete `src/app/(dash)` + `src/components/dash` from web; web type-check/lint/build green, with no remaining references.
- [ ] ESLint `no-restricted-imports`: confirm `packages/ui` imports nothing from any app; the panel imports no `tradie-mate-api`.
- [ ] *(If Playwright MCP + localhost available)* open one panel page, `browser_snapshot` to check a11y.

### Follow-up (outside this ADR's scope)
- Move the Puck editor (`/edit-site`, `/site-preview`) from web to the panel.
- Replace the prototype data in the panel with real core-API wiring (its own ADR/step).
- Gradually migrate the four v2 web pages (`/marketplace`, `/p`, `/track`, `/enterprise`) to the new set, then drop the v2 class recipe in `packages/ui`.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date approved:** 2026-11-29
- **Notes / Attached conditions:** Approved in chat ("Approve the ADR, move dash to panel + packages/ui"). Option A, 3 steps. Keep the no-API prototype; leave the Puck editor in web for now (follow-up). Conform to ADR-0006, do not change ADR-0006.
