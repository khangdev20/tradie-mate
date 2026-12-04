# ADR-0042: Close the Business Panel API gaps and fix the wired screens

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api` (internal routes and services, env test guard), `tradie-mate-business/api`, `tradie-mate-business/worker` and `db` (env test guard only), `tradie-mate-business/panel`, `packages/contracts`, `packages/ui` (Sidebar props only), `scripts/e2e-panel-core.mjs`
- **Related spec:** [`docs/specs/2026-12-05-panel-api-gaps-v2.md`](../specs/2026-12-05-panel-api-gaps-v2.md)
- **Amends:** [ADR-0036 Internal API v2](2026-12-02-internal-api-v2.md) (more fields, one more read route), [ADR-0037 Facade routes](2026-12-02-panel-facade-routes-in-scope.md) (role gating, report periods), [ADR-0039 Panel wiring](2026-12-04-panel-ui-api-wiring.md) (restores elements and fixes defects)
- **Related decisions:** [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), ADR-0040, ADR-0041

---

## 1. Context & Problem to Solve

ADR-0039 wired the Panel and removed elements that had no API source. Reading the code to plan those sources also showed that the wired screens have defects: Overview cannot load, job assignment always fails, report periods and GST labels are wrong, some saves are silently dropped, a manager can read owner-only money, and the shell shows invented figures. The spec lists each (D1 to D15) and each field to add.

ADR-0015 applies: no new tables, providers, route groups or feature areas.

## 2. Proposed Options & Trade-offs

### Option A (Proposed): fix first, then add fields that already have a data source

- **Technical description:**
  - Step B0: test database guard and defects D1 to D15.
  - Steps B1 to B5: additive fields on existing Core and Business routes, plus `GET /customers/:id/jobs` inside the existing customers group. Zod schemas in `packages/contracts`, exported from `./panel`.
  - Core computes all money and GST. Business redacts by role. The Panel formats only.
  - Report periods change from rolling windows to calendar periods to date.
  - `GET /v1/payments/invoices` and invoice reminders become owner only; Overview money is `null` for managers.
  - **No migration.** One optional JSON field (`description`) in the template preset and seed.
  - Phase C wires the new fields; Phase D hardening follows the approved plan, with the database guard moved into B0.
- **Advantages:** the Panel becomes correct before it becomes fuller; no schema risk; every restored element has a real source.
- **Disadvantages / Trade-offs:**
  - Some elements stay removed: auto-ask switch, enquiry suburb, fee footer, forecast money out, "Fast replies win", "Why you lost".
  - Report numbers will change for the same data, because the windows change.
  - Managers lose figures they can see today.
  - Quote screens stay empty for real businesses (no quote writer exists); published sites send no traffic or enquiries yet.
- **Risks & mitigations:**

  | Risk | Mitigation |
  |---|---|
  | Uncommitted Phase 1/2 work in the same files | Commit it before Phase B; re-read files at the start of each step |
  | Tests reach a real database | Guard is the first change, before any test run |
  | Slower Core queries from new joins | Bounded by page size and period; no index or migration without asking |
  | Older Core with newer Panel fails the schema parse | Deploy Core, Business, Panel in that order |

### Option B (Alternative considered): build every requested field, including the deferred ones
- **Reason for not choosing it:** needs migrations, a review-request sender, a quote decline flow and a bills feature. That opens feature areas ADR-0015 freezes, and several would display empty or invented values.

### Option C (Alternative considered): add fields only, leave defects for later
- **Reason for not choosing it:** new fields on a screen that cannot load, or under wrong GST labels, add no value and keep wrong money on screen.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Restored columns use real table header cells; "History", "Your website" and "By person" are headed regions at the next heading level.
- Rating and share bars keep a text value; bars are `aria-hidden`.
- Licence state is text ("Licence expired", "Expires 16 Dec"), not only the stripe pattern; the cell's accessible name includes it.
- Comparison notes read as words ("Up 14% on last quarter"), not an arrow alone.
- "Load more" states how many rows are loaded and announces the new total with `role="status"`.

### 3.2. Keyboard & Navigation
- Assigning a job has a full keyboard path that chooses person **and day**.
- A blocked person's cells are not selectable and say why.
- "View customer" and task actions are links with descriptive names.
- Confirm dialogs keep focus trap, Escape and return of focus. After "Load more", focus stays on the button or moves to the first new row.

### 3.3. Visual, Cognitive & Motor
- Existing tokens only; new text meets 4.5:1. Positive and negative changes carry words as well as colour.
- Interactive targets are at least 44×44px.
- Empty states explain why ("No quotes yet"), and BAS figures keep "guide only, not tax advice".
- Reduced motion rules from ADR-0039 stay.

---

## 4. Verification Plan
- [ ] A failing test first for each defect D1 to D15.
- [ ] Type-check and tests for contracts, Core, Business API after each step; real exit codes and counts reported.
- [ ] DB integration tests on a disposable loopback database only; the Neon database is never used.
- [ ] Panel type-check, lint, tests, build.
- [ ] `scripts/e2e-panel-core.mjs` updated for covered areas.
- [ ] Keyboard and screen reader checks; Playwright `browser_snapshot` where a signed-in local stack exists.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:** as given by the approver.

**Answers: panel-api-gaps-v2, section 10**

1. Working tree: do not start Phase B until `git status` is clean. If any other session is still editing the Phase 1/2 files (ADR-0040/0041), stop and tell me. Never mix that work into our commits. Re-read every file at the start of each step.
2. Reports periods: approved. Calendar periods to date; "This year" is the Australian financial year from 1 July. Use the org timezone for all period boundaries (not UTC). Add boundary tests (last day of a quarter, 30 June / 1 July, month rollover).
3. BAS: approved as quarterly for the Reports block; Overview tile stays on month basis. Show "guide only, not tax advice". Monthly lodgers are out of scope; say so in the UI copy.
4. Managers: approved as recommended. Money is null/hidden on Overview and Customers for managers. Keep it a single role-redaction helper so it is easy to relax later.
5. Forecast: approved, "money in" only.
6. `/dashboard/track`: approved. Remove from navigation and return not-found. Do not wire it to `POST /public/track`.
7. `templates.price_cents`: do NOT assume GST inclusive. Verify in the seed and in the checkout code (the amount sent to Stripe, any GST line). Show "inc GST" only if confirmed; otherwise show the price with no GST label and report what you found.
8. `packages/ui` Sidebar: approved for props only (workspace name, badges). Do not change any existing prop or behaviour.

**Conditions**

- Run B0 first (test database guard, then D1 to D15 with a failing test first for each). Then STOP and report. Do not start B1 until I say continue.
- New contract fields are optional or nullable so a newer Panel works against an older Core. Deploy order stays Core, Business, Panel.
- No migration and no new table or route group. If one is needed, stop and ask.
- Never touch the Neon database from `.env`. Tests run only against a disposable loopback Postgres/Redis in an empty environment.
- Deferred items in section 6 stay deferred (auto-ask, suburb, Stripe fee, money out, reply-speed win rate, loss reasons).
- Do not push. Commit per finished step only, conventional commits, never including files that are not yours.
- Record as technical debt, without fixing yet: the existing `/v1/sites/:id/assets` routes trust a client-supplied sha256 and size, return a 500 on a duplicate file, and return an empty `uploadUrl` from `complete`. Do not extend them; list them in the final report.
- Final report per step: real exit codes and counts for each check, files changed, commits, and what I must verify by hand.

**Technical debt recorded (not fixed in this round): `/v1/sites/:id/assets`**

1. Trusts a client-supplied `sha256` and size.
2. Returns a 500 on a duplicate file.
3. `complete` returns an empty `uploadUrl`.
