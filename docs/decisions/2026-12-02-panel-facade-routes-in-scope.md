# ADR-0037: Panel Facade routes in scope (phases 2 and 3)

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-business/api` (Facade + Native gap routes), `tradie-mate-api` (matching internal reads/writes from ADR-0036), `packages/contracts` (panel + core-internal schemas). Does **not** touch `tradie-mate-business/panel` or any UI. Does **not** authorise phase 4, Team, Integrations, Settings, or Plan routes.
- **Related spec:** [Panel API completion and core wiring](../specs/2026-12-02-panel-api-completion-and-core-wiring.md) §5 and §9, [Business Panel API skeleton](../specs/2026-12-02-business-panel-api.md), [Business Panel modules](../specs/2026-12-02-business-panel-modules.md)
- **Related decisions:** [ADR-0035](2026-12-02-business-panel-api.md) (Native launch routes — approved), [ADR-0036](2026-12-02-internal-api-v2.md) (Internal API v2 — companion), [ADR-0006](2026-11-28-business-website-service-architecture.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (B4 Team freeze, B8 launch priorities), [ADR-0017](2026-12-01-launch-delivery-sequence.md)

---

## 1. Context & Problem to Solve

ADR-0035 approved the Business API facade gateway and Native website routes (sites, versions, assets, domains, enquiries, traffic, public ingest). Facade boards (Customers, Schedule, Payments, Quotes, Reviews, Reports, Overview) and several Native gaps remain unbuilt. ADR-0015 previously treated those Facade screens as design-only until separately approved.

The completion spec (`2026-12-02-panel-api-completion-and-core-wiring.md`) proposes a phased delivery. This ADR answers **which phases are approved to implement** after ADR-0036 lands, without opening Insights/Digest (phase 4) or frozen Team / Integrations / Settings / Plan surfaces.

Also needed: Native gaps that unblock Panel shell and money flows (rollback, template checkout, `/v1/me` enrichment, profile switch, overview, OpenAPI body schemas) — these were listed in ADR-0035's deferred list / completion spec §5.1.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Approve phases 2 and 3 only (plus Native gaps); keep phase 4 and deferred areas out

- **Technical description:**

  **Phase 0 (this pair of ADRs):** ADR-0036 (Internal API v2) + this ADR. No code until both are approved.

  **Phase 1 (wiring — depends on ADR-0036):** Core internal writes `POST /jobs/from-enquiry`, `/sms`, `/payments/start`; shared zod in `packages/contracts`; `CoreApiClient.sendSms` required; Business enquiry accept and reply work against a real core. Business error mapping per completion spec §5.2.

  **Phase 2 — approved here:**
  - **Native gaps (§5.1):** `POST /v1/sites/:id/rollback`; `POST /v1/templates/:id/checkout` (owner only → core `payments/start`); enrich `GET /v1/me` (`orgName`, plan flags summary, `profiles[]`); `POST /v1/me/profile` (delegates to core `POST /auth/profile`); `GET /v1/overview` (core overview + Native website figures); OpenAPI component schemas via `zod-to-json-schema` (per ADR-0036 Q6).
  - **Enquiry quote:** until phase 3b, status-only; after 3b, call core hand-off and store quote id.
  - **Reply thread:** keep `repliedAt` only (ADR-0036 Q4) — no new table.
  - **Domain verify:** plain DNS lookup (ADR-0036 Q5).
  - **Facade:** `GET /v1/customers`, `GET /v1/customers/:id`, `GET /v1/payments/summary`, `GET /v1/payments/invoices`, `GET /v1/reports`. Matching core reads from ADR-0036 §4.2.
  - Aligns with ADR-0015 B8 (Customers, Tax report / Reports first among Facade money screens).

  **Phase 3 — approved here:**
  - **3a reads:** `GET /v1/quotes`, `/v1/quotes/summary`, `GET /v1/reviews`, `/v1/reviews/summary`, `GET /v1/schedule`, and finish Overview if not complete in phase 2.
  - **3b writes:** `PUT /v1/customers/:id/notes`, `PUT /v1/jobs/:id/assignment`, `POST /v1/quotes/nudge`, `PUT /v1/reviews/:id/reply`, `POST /v1/payments/invoices/:id/remind` (via core `/sms`). Matching core writes from ADR-0036 §4.3.

  **Explicitly out of scope (do not build without a new ADR + ADR-0015 §5 where required):**
  | Area | Why out |
  |---|---|
  | Phase 4: `GET /v1/insights/*`, digest, `POST /v1/insights/repeat/send` | Needs plan flag `insights` and separate Q2/Q4 decision; Insights is deferrable under ADR-0017 |
  | `/v1/team/*` | ADR-0015 freezes new Team features |
  | `/v1/integrations/*`, `/v1/settings/*`, `/v1/plan/*` | Not in phases 2–3; Settings/Plan reads can follow later under a new approval |
  | Customers CSV export | Deferred (ADR-0036 Q8) |
  | Panel UI wiring | Out of this work; API only |
  | Cache layer, GraphQL, generic proxy, syncing core rows into business tables | Completion spec §5.3 |

  **Every Facade route in an approved phase must:**
  - Use an existing role (O / W / R) and plan flag check where needed.
  - Call core only through `CoreApiClient` (3s timeout; no automatic retry on writes; one retry on idempotent reads).
  - Map core errors per §5.2 (`CORE_UNAVAILABLE`, `CORE_AUTH`, passthrough 409, etc.).
  - Return cursor pagination; never return a core field the board does not show.
  - Have zod schemas in `packages/contracts` for Panel response and core response.
  - Have route tests: happy path, 401/403/404/422, core timeout, core 5xx, core 409, cross-tenant.

  **No new logical table or new provider** without stopping to ask (ADR-0015 B2, B3). Implementation order after approval: phase 1 → 2 → 3, with checks after each phase.

- **Advantages:**
  - Unblocks B8-aligned Facade boards (Customers, Payments, Reports) then Quotes / Reviews / Schedule writes.
  - Keeps Insights and Team frozen until explicitly approved.
  - Matches completion spec recommendation for Q2 (phases 2 and 3 now).

- **Disadvantages / Trade-offs:**
  - Overview money tiles wait on phase 2 core reads; Insights stay sample/empty longer.
  - Enquiry quote is status-only until 3b.
  - Managers still cannot use Team / Settings / Plan from the API in this tranche.

- **Risks & mitigations:**
  | Risk | Mitigation |
  |---|---|
  | Scope expands into Insights/Team mid-implementation | This ADR lists them as out; agents must stop and ask |
  | Facade built before core reads exist | Phase order: 1 (writes) → 2 (reads + facade) → 3 |
  | New table sneaks in for reply thread or digest | ADR-0036 Q4 + this ADR forbid it for launch |
  | UI accidentally edited | Explicit API-only; do not touch `tradie-mate-business/panel` |

### Option B (Alternative considered): Approve phase 2 only; defer all phase 3

- **Reason for not choosing it:** Quotes and Customers are both B8 priorities; Reviews/Schedule are Core modules in the modules spec. Approving 3a/3b now avoids a second ADR for the same Facade tranche. Writes stay behind 3a reads in the delivery order.

### Option C (Alternative considered): Approve phases 2–4 including Insights/Digest

- **Reason for not choosing it:** Completion spec recommends phase 4 only when Insights flag (Q4) and screen scope (Q2) are decided. ADR-0017 marks Insights deferrable. Would widen launch surface without a plan-flag decision.

---

## 3. Pre-Decision Human Accessibility & UX Audit

**Not applicable — no UI change.** This ADR approves API routes and contracts only. Panel pages continue to use sample `_data` until a separate UI wiring ADR. No screen reader, keyboard, visual, cognitive, or motor surface changes in this change.

### 3.1. Semantics & Screen Reader
N/A — no UI.

### 3.2. Keyboard & Navigation
N/A — no UI.

### 3.3. Visual, Cognitive & Motor
N/A — no UI.

---

## 4. Open questions carried from the completion / skeleton specs

Answers below follow the completion-spec recommendations and ADR-0036. Listed here so Facade scope is self-contained.

| # | Question | Decision |
|---|---|---|
| Completion Q1 | New Internal API v2 ADR vs amend 0007? | New ADR-0036 (companion). |
| Completion Q2 / Skeleton Q2 | Which Facade phases / screens in launch API scope? | **Phases 2 and 3** (this ADR). Phase 4 and Team/Integrations/Settings/Plan **out**. |
| Completion Q3 | SMS overage / monthly cap? | Rate limits only; no new billing product (ADR-0036). |
| Completion Q4 | Reply thread table? | Keep `repliedAt` only. |
| Completion Q5 | Domain DNS approach? | Plain DNS lookup. |
| Completion Q6 | OpenAPI strategy? | `zod-to-json-schema`. |
| Completion Q7 | Core → business calls beyond webhook? | No. |
| Completion Q8 | Customers CSV in v2? | Deferred. |
| Skeleton Q1 | Facade vs Panel→core? | Facade (already ADR-0035). |
| Skeleton Q3 | Pagination? | Cursor (already ADR-0035). |
| Skeleton Q4 | Insights plan flag? | Document `insights`; **do not build** phase 4 until a later ADR sets the flag and approves routes. |
| Skeleton Q5 | Who reads crew/earnings? | Follow spec role table (owner for earnings; manager for jobs/customers as specified). |
| Skeleton Q6 | OpenAPI from zod? | Yes, via `zod-to-json-schema`. |
| Skeleton Q7 | `tradie` Panel access? | No (ADR-0035). |

---

## 5. Verification Plan
- [ ] After each approved phase: `tradie-mate-api` `npm run type-check`, `npm test`.
- [ ] `packages/contracts`, `tradie-mate-business/api`, `tradie-mate-business/db`: type-check and tests.
- [ ] `npm run check:migrations` when a migration is added.
- [ ] Phase 1 gate: enquiry accept → job in core; reply via SMS (test mode); documented in PR/report.
- [ ] Phase 2–3: route tests with stubbed core + contract test against shared zod; cross-tenant denial.
- [ ] End-to-end script from completion spec when Postgres + Redis available: public enquiry → accept → job exists → reply → `GET /v1/customers`.
- [ ] Confirm no files under `tradie-mate-business/panel` changed.
- [ ] Update status columns in `docs/specs/2026-12-02-business-panel-api.md` §§6–7 after implementation.
- [ ] N/A for browser Accessibility Tree (no UI change).

---

## 6. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** project owner
- **Date approved:** `2026-12-02`
- **Notes / Attached conditions:** Approved in chat. Phases 2 and 3 (plus Native gaps) in scope; phase 4 and Team/Integrations/Settings/Plan out; API only.
