# ADR-0036: Internal API v2 — scoped reads and writes for the Business Panel

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api` (internal routes under `/internal/orgs/:orgId/...`), `packages/contracts` (shared zod schemas + `CoreApiClient`), `tradie-mate-business/api` (caller via `CoreApiClient` only). Does **not** touch `tradie-mate-business/panel`, `tradie-mate-web`, or `tradie-mate-app` UI.
- **Related spec:** [Panel API completion and core wiring](../specs/2026-12-02-panel-api-completion-and-core-wiring.md), [Business Panel API skeleton](../specs/2026-12-02-business-panel-api.md)
- **Related decisions:** [ADR-0006](2026-11-28-business-website-service-architecture.md) (business/core boundary — **flags-only / read-only parts superseded here**), [ADR-0007](2026-11-28-core-outbox-and-internal-entitlements-api.md) (internal entitlements + outbox — **flags-only / read-only parts superseded here**), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017](2026-12-01-launch-delivery-sequence.md), [ADR-0035](2026-12-02-business-panel-api.md) (Native routes + facade gateway)
- **Supersedes (partial):** ADR-0006 and ADR-0007 statements that the internal API returns **flags only**, omits all personal data, and gives business **read-only** access. Entitlement pull, outbox, HMAC webhook, and service-token auth from those ADRs remain in force.

---

## 1. Context & Problem to Solve

ADR-0006 and ADR-0007 defined a narrow internal API: entitlement flags, no personal data, business read-only on core. That matched the website add-on sync. It no longer matches the Panel.

Today:
- Business `CoreApiClient` already declares `createJobFromEnquiry`, `startPayment`, and optional `sendSms`.
- Core only serves `GET /internal/orgs/:id/entitlements` and `POST /internal/sessions/resolve`.
- Enquiry `accept` and `reply` therefore fail against a real core with a core-unavailable style error.

The Panel boards need org-scoped customer names and phones, invoices, reviews, schedule, and three writes (create a job from an enquiry, send a transactional SMS, start a Stripe payment). Both the "flags only" and "read-only" rules must change on purpose.

Constraints that stay:
- Core owns jobs, customers, quotes, invoices, payments, reviews, licences (ADR-0006 ownership table).
- Business never reads core tables and never imports `tradie-mate-api` (ADR-0006 boundary).
- TradieMate never holds customer funds (ADR-0015 B7).
- No new logical table or new provider without scope approval (ADR-0015 B2, B3).
- Existing protections: bearer service token (current + next, constant-time), optional IP allowlist, `Cache-Control: no-store`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Internal API v2 — small, org-scoped, audited read + write surface

- **Technical description:**

  **Surface.** All new routes live under `/internal/orgs/:orgId/...`. One internal route per Panel need. Prefer a summary route over many small ones. No generic query endpoints.

  **Writes (phase 1, already declared on `CoreApiClient`):**
  | Route | Purpose | Reuse |
  |---|---|---|
  | `POST /jobs/from-enquiry` | Match/create customer by phone; create job. Source `WEBSITE` if missing from enum. Idempotent per enquiry id. Returns `{ jobId, customerId }` | `job.service`, customers |
  | `POST /sms` | Transactional SMS. Purposes: `enquiry_reply`, `quote_nudge`, `review_request`, `payment_reminder` | `sms.service` (extend beyond OTP) |
  | `POST /payments/start` | Start Stripe payment (template purchase / plan). Returns `{ clientSecret }` or Checkout URL. Money stays with Stripe / connected account | `payment.service`, `stripe.service` |

  **Reads (phases 2–3, as approved in ADR-0037):** customers (+ detail), schedule, payments summary + invoices, quotes (+ summary), reviews (+ summary), reports, overview. Insights reads stay out until a later approval. Team / members / documents status stay out with Team freeze.

  **Later writes (phase 3b, if ADR-0037 approves):** customer notes, job assignment (refuse when required docs expired → 409), quote nudge (via `/sms`), review reply, invoice remind (via `/sms`). Quote hand-off from enquiry after 3b.

  **Shared contract.** Request/response zod schemas in `packages/contracts` (`core-internal.ts`). Core builds responses; business parses them. `CoreApiClient.sendSms` becomes **required** once core ships `/sms`. Both type-checks fail if one side drifts.

  **Auth and tracing (new for v2, on top of ADR-0007 protections):**
  - Bearer service token: business sends current; core accepts current **and** next (`INTERNAL_SERVICE_TOKEN` / `INTERNAL_SERVICE_TOKEN_NEXT`). Constant-time compare (already in place).
  - Optional IP allowlist unchanged.
  - Accept and log `X-Request-Id` so one Panel call can be traced across both services.
  - Optional `X-Actor-Profile-Id` on writes for the audit row (which Panel user caused the write).
  - Rate limit per org on the internal API.

  **Token rotation runbook:**
  1. Set `INTERNAL_SERVICE_TOKEN_NEXT` on core to the new secret; deploy core.
  2. Set business `INTERNAL_SERVICE_TOKEN` to the new secret; deploy business.
  3. Promote next → current on core (`INTERNAL_SERVICE_TOKEN` = new, clear `INTERNAL_SERVICE_TOKEN_NEXT`); deploy core.
  4. Never log tokens. Never send them to the browser.

  **Idempotency and audit:**
  - Every write requires `Idempotency-Key`. Core stores it in the existing `idempotency_keys` table (no new table).
  - Every write writes an `audit_log` row: actor (service + optional profile id), org, action, target id. Payload holds ids and action names only — **no** phones, emails, names, or message bodies.
  - Audit `source` uses existing allowed values (`panel` / `website` / etc.); service calls that originate from the Panel map to `panel`.

  **Pagination and money:**
  - Cursor pagination: `?cursor=&limit=` (default 25, max 100).
  - Timestamps ISO 8601 UTC. Money as integer cents; `gstCents` where it matters. GST computed only by `gst.service`. Business never recalculates tax.
  - Insights/Reports figures must label exclusions ("Not counted yet") instead of estimating.

  **SMS rules (Spam Act 2003 + existing consent):**
  - Only to a number with an existing relationship (customer, enquiry sender, quote recipient).
  - Honour opt-outs. Opt-out line required for marketing-style purposes (`review_request`, `quote_nudge`). Transactional `enquiry_reply` in direct response does not need one.
  - Quiet hours default 8am–8pm in the business timezone, except `enquiry_reply` sent in direct response.
  - Rate limit per org and per number; conflict response includes `retryAfter`.
  - Log message id and purpose only — never the number or body.
  - Delivery record only if existing notification tables already cover it. **No new table.**

  **Personal data and privacy (Privacy Act 1988):**
  | Data that may cross the boundary | Why | Kept in business? |
  |---|---|---|
  | Customer name, phone, suburb, source, job counts, spend | Customers / Overview boards | No — read through, not stored |
  | Invoice amounts, status, GST cents, payout summary | Payments / Reports / Home | No |
  | Quote state, opened counts, amounts | Quotes board | No |
  | Review rating, text, reply | Reviews board | No |
  | Job schedule fields (person, day, suburb, status) | Schedule / Home | No |
  | SMS destination and body | Sent by core only; business passes purpose + minimal fields for enquiry reply | No body stored in business beyond existing enquiry row |

  - No bulk export route in v2 except customers CSV, which is **deferred** (owner only, audited, later ADR).
  - Logs: ids, route names, status codes. Never tokens, phones, emails, or message bodies.
  - Personal data only where a board shows it (section 4.2 of the completion spec).

  **Error mapping (business side, completion spec §5.2):**
  - Core timeout or 5xx → `502 CORE_UNAVAILABLE`
  - Core 401/403 → `502 CORE_AUTH` (config bug; alert)
  - Core 404 → `404 NOT_FOUND`
  - Core 409 → pass through as `409 CONFLICT` with `details`
  - (Existing `CORE_UNREACHABLE` 503 for entitlement-cache paths may remain for plan checks; new Facade/enquiry wiring uses `CORE_UNAVAILABLE` as specified.)

  **Direction of calls:** Core does **not** call business except the existing signed `POST /events/core` webhook. No new reverse dependency.

  **Schema / provider constraints for this ADR:**
  - No new logical table. Enum value `WEBSITE` on job source only if missing.
  - No new SMS or DNS provider. Twilio remains the SMS provider. Domain verify uses plain DNS lookup (no Cloudflare DNS API expansion) — confirmed under open questions.
  - If a later step appears to need a new table or provider, **stop and ask** before coding.

- **Advantages:**
  - Unblocks enquiry accept/reply and Panel Facade without copying core data into business.
  - Keeps a small, auditable surface instead of opening core's public per-tradie routes to the Panel.
  - Shared zod contract fails both builds on drift.
  - Explicitly supersedes only the outdated "flags-only / read-only" clauses; keeps outbox and entitlement sync intact.

- **Disadvantages / Trade-offs:**
  - Widens the internal attack surface (personal data + writes). Mitigated by org scoping, token + IP, idempotency, audit, rate limits, and no PII in logs.
  - Extra hop (Business → Core) for every Facade read.
  - SMS cost/overage billing is not redesigned here (see open questions).

- **Risks & mitigations:**
  | Risk | Mitigation |
  |---|---|
  | Cross-org data leak | Org id in path; org existence check; every query filters by org; cross-org tests required |
  | Replay / double job on accept | `Idempotency-Key` + enquiry-id idempotency on `from-enquiry` |
  | Token leak | Never log; rotation runbook; next-token window |
  | Spam Act / consent breach | Purpose enum, quiet hours, opt-out, rate limits, relationship check |
  | Scope creep (insights, team, CSV, new tables) | Explicitly out of this ADR; ADR-0037 and ADR-0015 §5 gate them |

### Option B (Alternative considered): Amend ADR-0007 in place instead of a new ADR

- **Reason for not choosing it:** Completion spec Q1 recommends a new "Internal API v2" ADR that links and supersedes the flags-only / read-only parts. A new ADR keeps the historical decision clear and avoids rewriting an already-shipped outbox ADR.

### Option C (Alternative considered): Panel calls core public routes with the user session

- **Reason for not choosing it:** Rejected by ADR-0035 / skeleton Q1. Two origins/CORS; core public routes are per-tradie, so owners cannot see crew org-wide data.

### Option D (Alternative considered): Copy customers/jobs/invoices into the business DB

- **Reason for not choosing it:** Violates ADR-0006 ownership; creates sync and privacy burden; completion spec §5.3 forbids background sync of core data into business tables.

---

## 3. Pre-Decision Human Accessibility & UX Audit

**Not applicable — no UI change.** This ADR is API/infra only (`tradie-mate-api` internal routes, `packages/contracts`, Business API caller). It does not modify Panel, web, or mobile screens or interactions.

### 3.1. Semantics & Screen Reader
N/A — no UI.

### 3.2. Keyboard & Navigation
N/A — no UI.

### 3.3. Visual, Cognitive & Motor
N/A — no UI.

---

## 4. Open questions from the completion spec (answered with recommendations)

| # | Question | Decision in this ADR |
|---|---|---|
| 1 | Amend ADR-0007, or new Internal API v2 ADR? | **New ADR (this one).** Supersedes flags-only and read-only parts of ADR-0006/0007; links them. |
| 2 | Which Facade phases? | Decided in **ADR-0037**: phases 2 and 3 now; phase 4 and Team/Integrations/Settings/Plan out. |
| 3 | SMS limits and who pays beyond plan allowance? | **Keep existing Twilio path.** Enforce per-org and per-number rate limits (quiet hours, opt-out). No new billing surface or overage product in this change. Cap/overage pricing deferred to a billing ADR if needed. |
| 4 | Reply thread table? | **Keep `repliedAt` only for launch.** No new logical table (ADR-0015 B3). Revisit with scope approval if a thread board ships. |
| 5 | Domain DNS: Cloudflare DNS API vs plain lookup? | **Plain DNS lookup.** Tradie adds records; business verifies with standard DNS. Avoids a new provider use of Cloudflare beyond approved R2 (ADR-0015 B2). |
| 6 | OpenAPI: `zod-to-json-schema` or zod 4? | **`zod-to-json-schema`** for now. Smaller change than migrating the monorepo to zod 4. |
| 7 | Should core call business besides `POST /events/core`? | **No.** |
| 8 | Customers CSV export in v2? | **Deferred.** Owner-only, audited export needs its own approval later. |

---

## 5. Verification Plan
- [ ] Core route tests for every new internal route: 401 without token, 403 blocked IP, 404 unknown org, cross-org isolation, validation errors, idempotent replay returns the same result.
- [ ] Service tests: SMS rules (consent, quiet hours, rate limit, opt-out); `from-enquiry` customer match by phone and no duplicate on replay.
- [ ] `packages/contracts`: schemas + required `sendSms` on `CoreApiClient`; both sides type-check.
- [ ] Business maps core failures per §5.2; enquiry accept/reply work against real core when Postgres + Redis are up.
- [ ] `npm run type-check` and `npm test` in `tradie-mate-api`, `packages/contracts`, `tradie-mate-business/api` (and db if touched).
- [ ] `npm run check:migrations` if any migration is added (enum-only preferred; no new logical table without asking).
- [ ] N/A for browser Accessibility Tree (no UI change).

---

## 6. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** project owner
- **Date approved:** `2026-12-02`
- **Notes / Attached conditions:** Approved in chat. Implement phases 1–3 per ADR-0037; no Panel UI; no new logical table or provider without asking.
