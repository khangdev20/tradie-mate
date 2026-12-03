# ADR-0039: Wire the Business Panel UI to the Business API

## Metadata
- **Date created:** 2026-12-04
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-business/panel` (data layer, adapters, query hooks, shared state components incl. the "Sample data" tag, a Panel-local test runner) **plus ONE small approved change in `packages/contracts`**: add an `exports` map with `"."` (existing entry) and `"./panel"` (a browser-safe entry re-exporting only `panel-api`, `api-error` and `core-internal`; no signing, queues, openapi or `node:*` imports). The Panel imports from `@tradiemate/contracts/panel`. **No other change** to `tradie-mate-business/api`, `tradie-mate-api`, `packages/ui`. **`packages/contracts` must be built before the Panel builds.** If anything else needs a change, stop and report.
- **Related spec:** [`docs/specs/2026-12-04-panel-api-wiring.md`](../specs/2026-12-04-panel-api-wiring.md) (this ADR implements it); [`2026-12-02-business-panel-modules.md`](../specs/2026-12-02-business-panel-modules.md); [`2026-12-02-business-panel-api.md`](../specs/2026-12-02-business-panel-api.md); [`2026-12-02-panel-api-completion-and-core-wiring.md`](../specs/2026-12-02-panel-api-completion-and-core-wiring.md).
- **Related decisions:** [ADR-0035 Business Panel API](2026-12-02-business-panel-api.md), [ADR-0036 Internal API v2](2026-12-02-internal-api-v2.md), [ADR-0037 Panel Facade routes in scope](2026-12-02-panel-facade-routes-in-scope.md) (the routes being wired); [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) §2.3 (local dev tools need no scope approval but are listed here); [ADR-0017 delivery sequence](2026-12-01-launch-delivery-sequence.md).
- **Design source:** the OS-style `docs/design/Site*.dc.html` boards already implemented by the Panel; **no visual change** is approved by this ADR.

---

## 1. Context & Problem to Solve

- The Business API serves 51 routes (Native under ADR-0035, Facade under ADR-0037). The Panel currently calls only `/v1/me`, sites list/create/publish. Every other dashboard screen reads sample data from `src/app/dashboard/_data/*.ts`, so owners see invented figures.
- Verified against the code: `src/lib/api.ts` has `request()` (credentials include, 12s timeout, `X-Expected-Profile-Id`, session events) but no schema parse, no `Idempotency-Key`, no `If-Match`, and an untyped error body. `providers.tsx` already sets React Query `staleTime 30s, retry 1`. `panel-session.tsx` already clears the query cache on identity change and sign-out and gates owner-only routes. `@tradiemate/contracts` already exports zod schemas for every route being wired (`panel-api.ts` for Native, `core-internal.ts` for Facade). The Panel has **no test runner**.
- Constraint: the session is a cross-origin HttpOnly cookie, so server components cannot forward it; data screens must fetch on the client. The Panel already uses React Query, so no new fetching library is needed.
- Goal: replace sample data with real API data **only where every displayed field has an API source**, convert shapes in an adapter layer (never rewrite components), keep all layouts/tokens/components, and label everything that stays sample.

## 2. Proposed Approach (Option A — recommended)

**Client-side React Query direct to the Business API**, one resource at a time, in five phases. No Next route-handler proxy (the cookie already works cross-origin; a proxy would add a server surface and duplicate CORS/auth).

### 2.1 Foundation (Phase 1)
- Add `@tradiemate/contracts` (`"*"`, workspace) to Panel `dependencies`. **Amendment 1:** add an `exports` map to `packages/contracts` with `"."` (the existing entry) and `"./panel"` — a browser-safe entry that re-exports only `panel-api`, `api-error` and `core-internal` (no signing, queues, openapi or `node:*` imports). The Panel imports schemas/types from `@tradiemate/contracts/panel`. **`packages/contracts` must be built (`npm run build` there) before the Panel type-checks/builds.** Verify the Business API and Core API builds still pass after the exports change. `zod` already present in the Panel.
- Extend `request()` (do not replace): accept a zod schema and parse every success body; on parse failure throw a typed error that reports the **schema path only, never the data**; add `Idempotency-Key` header on writes that need one; add `If-Match` on draft saves; extend `PanelApiError` with `code` and `details`. Keep credentials/timeout/`X-Expected-Profile-Id`/session events.
- `src/lib/format.ts`: integer cents → AUD; UTC → business timezone dates; relative time. GST comes from the API, never recalculated.
- `src/lib/api/<resource>.ts` (one per resource) + `src/lib/queries/<resource>.ts` (hooks + keys). **Query keys include org id and profile id**; cache cleared on profile change and sign-out (existing gate already signals both). Lists use `useInfiniteQuery` with the API cursor and a "Load more" button. Mutations invalidate matching keys.
- `src/lib/adapters/<resource>.ts`: API model → the exact props the existing component already takes. Components are not rewritten.
- `src/components/states.tsx`: shared Loading (skeleton in final layout, `aria-busy`), Empty, Error (plain words + Retry), Forbidden ("Only the owner can see this"), PlanMissing (upsell link to Plan), Offline/stale banner. Reuse existing tokens/classes; no new visual language.
- **Test runner (dev tool, Panel only):** `vitest`, `@testing-library/react`, `jsdom` as devDependencies; `vitest.config.ts` with `environment: 'jsdom'` and esbuild `jsx: 'automatic'` (no extra react plugin). Simple `fetch` mocks (no `msw`). Add `test` script.

### 2.2 Waves (Phases 2–4)
- **Wave 1 (Native, ADR-0035):** Enquiries, Traffic, Domain, Editor, Templates + store, Published + sites list. **Amendment 2:** Native **writes ship with their Wave 1 screens** — enquiry reply/accept/close/quote, draft save/publish/rollback, domain create/verify/primary/delete, template checkout.
- **Wave 2 (Facade reads, ADR-0037):** Overview, Customers, Payments (payouts stay sample), Reports.
- **Wave 3 (Facade reads + Facade writes only):** Quotes, Reviews, Schedule; writes = customer notes, invoice remind, review reply, nudge, job assignment. (Native writes already shipped in Wave 1.)
- **Phase 5:** delete `_data` files with zero importers; add a small visible "Sample data" tag to every screen that stays sample. **The tag is built inside the Panel (`src/components/states.tsx`); `packages/ui` is not edited.**

### 2.3 Screens that stay sample (labelled)
Insights (all four tabs), Digest, Team, Integrations, Settings, Plan, Customer texts (SMS), Track, and Payments **payouts** list. No approved route exists (ADR-0015/0037). Each keeps its layout and shows a "Sample data" tag built in the Panel's `src/components/states.tsx` (or the existing `SampleAction` pattern); `packages/ui` is not edited. No sample action reports real success.

### 2.4 Mutation & safety rules
- Customer-visible actions (reply, accept, nudge, remind, review reply, publish, domain changes, checkout) require a **confirm step naming the effect and recipient/count**.
- One `Idempotency-Key` (`crypto.randomUUID()`) per user intent, reused on retry of the same intent, new for a new intent.
- No optimistic update for anything that sends a message or moves money; optimistic allowed only for easily-undone status changes (e.g. close enquiry) with rollback.
- Draft save uses `If-Match`; on **409** show "This draft changed in another tab" + a reload action; never overwrite silently.
- Domain screen shows the status the API returns; **never claims live unless the API says so** (DNS verify is not final).
- After success: invalidate list+detail keys and move focus to the changed row or confirmation. Write errors show inline near the control.

## 3. Alternatives Considered
- **Option B — Next route handlers as proxy:** rejected; adds a server surface, duplicates CORS/auth, and the cross-origin cookie already works client-side.
- **Option C — rewrite components to the API shape:** rejected; violates "no visual change" and the adapter principle; larger diff and regression risk.
- **Option D — wire everything including Insights/Team/etc.:** rejected; no approved routes (ADR-0015/0037); would show fake figures.

## 4. Pre-Decision Human Accessibility & UX Audit (WCAG AA)

- **Async states:** every wired region has Loading (`aria-busy`, skeleton in the final layout so no layout jump), Empty (message + next action), Error (`role="alert"`, plain words + Retry), Forbidden (owner-only message, no data rendered), PlanMissing (upsell, no retry loop), Offline/stale (banner + Retry, last data marked out of date). Results announced via `role="status"`.
- **Focus after mutations:** focus moves to the updated row or the confirmation message; never lost to `document.body`. Confirm dialogs trap focus, close on Escape, and return focus to the trigger.
- **Live regions:** pending-write progress and mutation results announced in a live region; write errors also shown inline near the control.
- **Controlled filters/tabs/toggles:** keep current roles; selected state driven by query state and announced (`aria-pressed`/`aria-selected` as today).
- **Pagination:** cursor lists use a "Load more" button stating how many are loaded (no unbounded infinite scroll).
- **Status not colour-only:** existing `StatusDot` + text retained.
- **Reduced motion:** skeletons do not shimmer under `prefers-reduced-motion`; transitions respect it.
- **Touch targets:** interactive controls stay ≥44px on narrow widths.
- **Privacy:** no personal data in URLs, query keys that are logged, `console.*`, analytics, error reports, `localStorage` or `sessionStorage`; ids in URLs. Parse failures report schema path only. Customer phones shown only where the board shows them; no new call/copy actions.
- **No fake success:** sample actions stay disabled/labelled; real buttons report success only after the API succeeds.

## 5. Known API limits surfaced in the UI (not hidden)
- Domain verify records a check but is not a real DNS check yet → show returned status, never claim live prematurely.
- Enquiry accept/reply depend on core; when unreachable show "Couldn't reach TradieMate. Try again." (leave enabled, show API error).
- Enquiry quote only changes status until core hand-off is wired.
- No reply-history table → show only `repliedAt`.
- Facade lists partially filterable → where a filter is unsupported, say so in the UI rather than silently filtering a partial page.

## 6. Verification Plan
Per phase: `npm run type-check`, `npm run lint`, `npm run build`, and the new tests in `tradie-mate-business/panel`.
Per wired screen: adapter unit tests (empty/zero/null/long text); component tests with mocked API for loading/filled/empty/error/forbidden/plan-missing; mutation test (confirm step, idempotency reuse on retry, error shown, focus moved); contract test parsing a fixture with the contracts schema.
`grep` shows no import of a deleted `_data` file. Confirm no change to `packages/ui`, `tradie-mate-business/api`, `tradie-mate-api`, `packages/contracts`.
If `npm run dev:business` is available, sign in as owner and as manager and walk each wired screen; otherwise state plainly what was not verified.

## 7. Open questions (resolved as recommended by the spec)
1. React Query direct (not a proxy). 2. Strict schema parse everywhere; failure → error state + schema path, never data. 3. Visible "Sample data" tag on unwired screens. 4. Build-status polling every 5s, stop on final state. 5. Simple fetch mocks (no msw). 6. Accept/reply stay enabled; show the API error when core is unreachable.

## 8. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User
- **Date approved:** 2026-12-04
- **Notes / Attached conditions:** Approved with two amendments. (1) One small `packages/contracts` change allowed: an `exports` map with `"."` and a browser-safe `"./panel"` entry re-exporting only `panel-api`, `api-error`, `core-internal`; Panel imports `@tradiemate/contracts/panel`; contracts must be built before the Panel; verify API and core builds still pass. (2) Native writes ship with their Wave 1 screens; Wave 3 keeps only Facade writes. The "Sample data" tag is built inside the Panel (`components/states.tsx`); `packages/ui` is not edited.

## 9. Amendments after approval (2026-12-03, User)
- **Domain:** approved to **rewrite the component behaviour** to the real flow (list domains, DNS records from the API, status from the API, never show "live" unless the API says so). This is the only approved component rewrite.
- **Published (`/dashboard/published`):** do **not** wire; label "Sample data". Build status lives in `/sites` and the editor.
- **Enquiries and Traffic:** do **not** rewrite components or fake data; keep as "Sample data" for now. The user is adding API fields separately (`messagePreview` on the enquiry list item, a daily series on the traffic summary). **Do not implement Enquiries or Traffic wiring until the user confirms the contracts are updated.**
- **Proceed now with:** `/sites` (schema parse, versions, build-status polling, publish confirm), Domain (rewritten), Templates and Editor (assess and wire what has a source, report the rest), then Wave 2 (Overview, Customers, Payments without payouts, Reports) and Wave 3 (Quotes, Reviews, Schedule and Facade writes).
- Same rules: no visual change, adapters not component rewrites (except Domain), "Sample data" label on anything unwired, no fake success, report per phase, no git commit.