# ADR-0045: UI-only sync of wired Business Panel screens to design

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-business/panel` only (page/components presentation). **No** changes to `packages/contracts`, Business/Core APIs, query hooks, adapter data mapping, mutations, Idempotency-Key, confirm steps, role redaction, or test intent.
- **Related spec:** N/A (visual restoration). Audit: [`docs/design/panel-wired-vs-design-audit.md`](../design/panel-wired-vs-design-audit.md).
- **Related decisions:** [ADR-0033 OS board sync](2026-12-02-panel-os-design-board-sync.md), [ADR-0039 Panel wiring](2026-12-04-panel-ui-api-wiring.md) (no visual change was approved at wire time), [ADR-0042 API gaps](2026-12-05-panel-api-gaps-v2.md) (restored fields + a11y; some elements stay removed).

---

## 1. Context & Problem to Solve

ADR-0039/0042 wired Overview, Customers, Payments, Reports, Quotes, Reviews, Schedule, Enquiries, Traffic, Domain, `/sites`, and Templates store to real APIs. Loading/empty/error chrome, filter controls, section order, money formatting, and removed-no-API layout reflow drifted so wired screens no longer match the Site* boards or the unwired sample screens (Team, Plan, Integrations, Settings).

Goal: restore **look** only — same components/classes/tokens as design and unwired peers — without changing data or behaviour. Full per-screen diff list lives in the audit file.

Constraints from the task and prior ADRs:
- Do not re-add elements removed for lack of an API source; reflow layout so absence does not leave empty grid cells or orphan labels.
- Prefer Panel `panel-*` / existing `@tradiemate/ui` / tokens; do not edit `packages/ui` unless broken for all screens (then stop and ask).
- Keep ADR-0042 a11y (table headers, `role="status"`, focus, 44px targets, contrast, reduced motion).
- Commit per screen group with `style(panel): …`; do not push.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Shared chrome first, then screen groups against `3a9ca77` + boards

- **Technical description:**
  1. Restyle `states.tsx` and polish `load-more.tsx` to OS/`tm-*` (and keep Domain/`sites` readable on comfortable `panel-*` where that shell is intentional) — one empty/loading/error card language, motion-safe skeletons, plain-language copy, one action.
  2. Per screen group: restore layout classes, Segmented/FilterChipCount/DashCard/Eyebrow/StatBand/Group usage, spacing/type/badges, `formatAUD` everywhere money is shown in UI strings, responsive collapse; leave data hooks/adapters/mutations untouched.
  3. Before/after screenshots under `docs/design/panel-sync/`; after each group run Panel type-check, lint, test, build; commit that group only.
- **Advantages:** Matches user hard rules; smallest behavioural risk; reuses unwired patterns; audit already lists concrete diffs.
- **Disadvantages / Trade-offs:** Some board elements stay absent (no API); Quotes/Traffic/Reviews top layouts will be “design minus removed blocks,” not pixel-identical to sample boards.
- **Risks & mitigations:**
  - Accidental behaviour change → touch only classNames/JSX structure/copy in views; never query/adapter/API files unless a pure presentational helper (e.g. display `formatAUD` in a component).
  - Test selector breakage → update tests only when markup they query changes; report why.
  - Dirty tree / concurrent edits → re-read `git status` before each commit; stop if foreign uncommitted work touches the same files.

### Option B (Alternative): Full rewrite of each wired screen from the HTML board
- **Reason for not choosing it:** High regression risk to wiring/a11y; violates “no new visual language” and adapter-not-rewrite spirit of ADR-0039.

### Option C (Alternative): CSS-only overrides without JSX restore
- **Reason for not choosing it:** Cannot fix wrong component choice (pills vs `FilterChipCount`, LeaderRow vs bars, section order) or shared state chrome.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Preserve existing landmarks, one `h1` via `DashboardPage` toolbar (OS) or `panel-h1` (comfortable).
- Keep table `scope` / captions; rating/share bars stay `aria-hidden` with text values; Load more count stays `role="status"`.
- Empty/error/forbidden continue `role="status"` / `role="alert"`; loading keeps `aria-busy`.

### 3.2. Keyboard & Navigation
- No change to focus traps on confirms, Segmented arrow keys, or schedule assign keyboard path.
- Interactive targets remain ≥44px (especially filter chips and table row hit areas on coarse pointers).
- After Load more, existing focus behaviour stays.

### 3.3. Visual, Cognitive & Motor
- Tokens only; contrast ≥4.5:1 for text; status never colour alone (`StatusDot` + label).
- Positive/negative deltas keep words + colour.
- Skeletons respect `motion-safe` / `prefers-reduced-motion`.
- At 390px: no horizontal **page** scroll; tables stay in `TableScroll` / overflow containers.

---

## 4. Verification Plan
- [ ] Audit file reviewed with this ADR.
- [ ] Before screenshots (1440 + 390) for each wired screen + Team reference.
- [ ] After each commit group: after screenshots; `npm run type-check`, `lint`, `test`, `build` in `tradie-mate-business/panel` with real exit codes reported.
- [ ] Existing tests pass; any test edit explained.
- [ ] Final remaining-diff list + hand verification checklist (light, 1440 and 390; dark N/A unless decided otherwise).
- [ ] No push; commits only when requested / as agreed per group.

---

## 5. Human Sign-off
- **Decision:** `APPROVED` (Option A)
- **Approver:** Khang Vo
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:**
  1. Customers Owing: restyle as a chip/segmented option; keep the server-side filter behaviour exactly as is.
  2. Reports By person: restore bars. Scale bar width to the largest value in the list; label with the amount only, no percentage, unless the API returns a total.
  3. Quotes Won this month: use the single metric card from `3a9ca77` if the data shape allows; otherwise keep the grid and report why.
  4. Traffic: keep the muted helper line; no invented period change.
  5. `/sites`: stay on the comfortable `panel-*` chrome. Out of scope beyond shared states.
  6. Filter counts (`FilterChipCount`, Segmented counts) only when the API returns totals; otherwise omit the number. Never show loaded-page counts as totals.
  7. Load-more text: `"Showing N of T"` only when T comes from the API; otherwise `"Showing N so far"` while a next page exists. Do not imply the list is complete.
  8. Overview date line: computed from the real current date in the organisation timezone, never hard-coded.
  9. Delta tone: danger colour only for metrics where a decrease is bad (revenue); neutral for costs and GST. Words (`"Up 14%"`, `"Down 8%"`) always stay.
  10. Customer money formatting must use `formatAUD` like the other screens.
  11. Dark mode is N/A. Do not add a toggle.
  12. Overview: restore “Your website” placement and the Edit site action only if the link target already exists (`/edit-site`); do not add routes.
  13. Screenshots: if no signed-in local stack exists, use fixtures and say so in the report. Save before/after under `docs/design/panel-sync/`.
  14. Commit per screen group as `style(panel): …`; do not push; re-read git status before each commit.
