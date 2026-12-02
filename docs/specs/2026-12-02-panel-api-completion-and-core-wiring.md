# Business Panel API: completion and core wiring

Status: DRAFT (needs ADRs and human approval before code)
Date: 2026-12-02
Scope: finish the Business API (`tradie-mate-business/api`), add the core internal routes it depends on (`tradie-mate-api`), and define the contract between them (`packages/contracts`). Panel UI wiring is out of scope.
Builds on: `docs/specs/2026-12-02-business-panel-api.md` (skeleton), `docs/specs/2026-12-02-business-panel-modules.md` (what each module needs), ADR-0035 (Native routes, approved)
Governed by: ADR-0006 (business and core boundary), ADR-0007 and `2026-11-28-core-outbox-and-internal-entitlements-api.md` (internal API), ADR-0015 (scope freeze), ADR-0017 (launch sequence)

## 1. Where things stand (checked 2026-12-02)

| Area | State |
|---|---|
| Business Native routes (sites, versions, draft, assets, domains, enquiries, traffic, public ingest, `/docs`) | Built (ADR-0035) |
| Business `GET /v1/me` | Built, minimal (`accountId, profileId, orgId, role, expiresAt`) |
| Business to core calls | `CoreApiClient` declares `getOrgEntitlements`, `createJobFromEnquiry`, `startPayment`, `sendSms` |
| Core internal routes | Only `GET /internal/orgs/:id/entitlements` and `POST /internal/sessions/resolve` exist |
| Result today | Enquiry `accept` and `reply` call core routes that do not exist, so they fail with a core-unavailable error against a real core |
| Business Facade routes (customers, schedule, payments, quotes, reviews, reports, insights, digest, team, integrations, settings, plan) | None built (about 35 endpoints) |
| Native gaps | `rollback`, template `checkout`, `POST /v1/me/profile`, `GET /v1/overview`, `/v1/me` enrichment, reply thread table, real Cloudflare DNS check, quote hand-off, OpenAPI body schemas |

## 2. The rule that blocks this work today

The internal API header in `routes/internal/index.ts` and ADR-0006/0007 say the internal API returns flags only, omits personal data, and gives the business service read-only access.

The Panel needs customer names and phones, invoices and reviews (personal data), and three writes (create a job, send an SMS, start a payment). Both rules must change, on purpose, in an ADR.

Decision for the ADR: **Internal API v2.** Core exposes a small, org-scoped, audited set of reads and writes to the business service, and nothing else. This spec defines that set.

## 3. Design principles

1. **Core owns data and money. Business owns the website and the Panel gateway.** Business never reads core tables directly (ADR-0006). It calls core's internal API.
2. **Facade, not proxy.** Business routes return shapes that match the Panel boards. Core routes return domain data. Business maps one to the other.
3. **Smallest surface.** One internal route per Panel need. Prefer a summary route over many small ones. No generic query endpoints.
4. **One schema, two sides.** Request and response schemas live in `packages/contracts` (zod). Core validates what it sends, business parses what it receives. A change breaks both type-checks.
5. **Every internal call is scoped to one org.** The org id is in the path, core checks the org exists, and every query filters by it.
6. **Personal data only where a board shows it**, and never in logs.
7. **No new tables unless a spec row needs one** (B3, B5 in ADR-0015). Each new table gets approval.

## 4. Core internal API v2 (`tradie-mate-api/src/routes/internal`)

All routes sit under `/internal/orgs/:orgId/...`. Existing protections stay: bearer service token (current and next, constant-time compare), optional IP allowlist, `Cache-Control: no-store`.

New for v2:
- `X-Request-Id` is accepted and logged so one Panel call can be traced across both services.
- `X-Actor-Profile-Id` (optional) records which Panel user caused a write, for the audit log.
- Every write writes an `audit_log` row (actor, org, action, target id, no personal data in the payload).
- Writes require `Idempotency-Key`. Core stores it with the existing `idempotency_keys` table.
- Errors use the existing core internal shape. Business maps them to the Panel error shape `{error, code, details?}`.
- Pagination is cursor based (`?cursor=&limit=`, default 25, max 100), the same as Panel Q3.
- Timestamps are ISO 8601 UTC. Money is integer cents with a `gstCents` field where it matters.

### 4.1 Writes (needed first, already declared in `CoreApiClient`)

| Route | Purpose | Reuse | Notes |
|---|---|---|---|
| `POST /jobs/from-enquiry` | Create customer (or match by phone) and a job from an accepted enquiry | `job.service`, customers table | Idempotent per enquiry id. Returns `{ jobId, customerId }`. Source is `WEBSITE` (add enum value only if missing) |
| `POST /sms` | Send a transactional text | `sms.service` (extend: today it only sends OTPs) | Purposes: `enquiry_reply`, `quote_nudge`, `review_request`, `payment_reminder`. See 4.4 |
| `POST /payments/start` | Start a Stripe payment (template purchase, plan change) | `payment.service`, `stripe.service` | Returns `{ clientSecret }` or a Checkout URL. Money never sits with TradieMate (B7) |

### 4.2 Reads for the Facade (each maps to a Panel module)

| Route | Returns | Panel use | Source tables |
|---|---|---|---|
| `GET /customers`, `GET /customers/:id` | Name, phone, suburb, source, jobs count, spent, last job | Work: Customers | `customers`, `jobs`, `invoices` |
| `GET /schedule?from=&to=` | Jobs by person and day, `unassigned[]` | Work: Schedule | `jobs`, `profiles` |
| `GET /payments/summary` | Owed, overdue, paid this month, GST, next payout | Money: Payments, Home | `invoices`, `payouts`, `payment_ledger` |
| `GET /payments/invoices?status=&cursor=` | Invoice list | Money: Payments | `invoices` |
| `GET /quotes/summary`, `GET /quotes?state=` | Win rate, waiting amount, reply time, rows with opened counts | Work: Quotes | `quotes`, `quote_events` |
| `GET /reviews`, `GET /reviews/summary` | Rating, list, needs-reply | Inbox: Reviews | `reviews` |
| `GET /reports?period=` | Revenue, jobs, average job, repeat rate, weekly revenue, BAS figures | Money: Reports | `invoices`, `expenses`, `gst.service` |
| `GET /overview` | Money tiles, today's jobs, needs attention | Home | the above, one query set |
| `GET /team` | People, role, licence status, blocked jobs | Team | `profiles`, `trade_documents`, `document-expiry.service` |
| `GET /insights/{money,leads,crew,repeat}` | One payload per tab | Insights | `jobs`, `invoices`, `customers`, `job_time_entries` |

Rules:
- GST is computed by core (`gst.service`). Business never recalculates tax.
- Documents are tied to a tradie, so team and licence reads must resolve org membership first. This is a schema join, not a schema change.
- Insights and Reports figures must say what they exclude ("Not counted yet") instead of estimating.

### 4.3 Writes for later phases

| Route | Purpose | Phase |
|---|---|---|
| `PUT /customers/:id/notes` | Customer notes | 3b |
| `PUT /jobs/:id/assignment` | Assign a person. Core refuses if a required document is expired, returns a conflict with the reason | 3b |
| `POST /quotes/nudge` | Nudge old quotes (sends texts through `/sms`) | 3b |
| `PUT /reviews/:id/reply` | Public reply | 3b |
| `POST /enquiries/:id/quote` hand-off | Opens a quote for the customer | 3b |

### 4.4 SMS rules (Spam Act 2003 and the existing consent rules)

- Only to a number that has an existing relationship with the business (customer, enquiry sender, quote recipient).
- Honour opt-outs. Add an opt-out line for marketing-style purposes (`review_request`, `quote_nudge`). Transactional replies to an enquiry do not need one.
- Quiet hours (default 8am to 8pm in the business timezone) except for `enquiry_reply` sent in direct response.
- Rate limit per org and per number. Return a conflict with `retryAfter`.
- Log the message id and purpose, never the number or the body.
- Store a delivery record only if the existing notification tables already cover it. No new table.

## 5. Business API completion (`tradie-mate-business/api`)

### 5.1 Native gaps

| Item | Work |
|---|---|
| `POST /v1/sites/:id/rollback` | Publish an earlier version as a new version. Reuse the publish queue |
| `POST /v1/templates/:id/checkout` | Owner only. Calls core `payments/start`. Returns `{ url }`. Entitlement arrives later by `entitlements.changed` |
| `GET /v1/me` | Add `orgName`, plan flags summary, `profiles[]` for the business switcher |
| `POST /v1/me/profile` | Switch profile. Delegates to core `POST /auth/profile` |
| `GET /v1/overview` | Calls core `/overview`, adds Native figures (website visits, booking requests) |
| Enquiry `quote` | After 3b, call core to open the quote and store its id. Until then it only sets the status |
| Enquiry reply thread | Needs a new logical table. Requires scope approval (B3). Decide in the ADR, or keep `repliedAt` only |
| Domain verify | Real DNS check. Cloudflare is an approved provider for R2, so using its DNS API for domains is a new use. Confirm in the ADR |
| OpenAPI | Build real component schemas from zod. Zod 3 has no `toJSONSchema`, so use `zod-to-json-schema` or move to zod 4. Pick one in the ADR |

### 5.2 Facade routes (build order follows ADR-0015 B8: Quotes, Tax report, Expenses, Customers first)

| Phase | Routes | Needs from core |
|---|---|---|
| 2 | `GET /v1/customers`, `/v1/customers/:id`, `GET /v1/payments/summary`, `/v1/payments/invoices`, `GET /v1/reports` | 4.2 customers, payments, reports |
| 3a | `GET /v1/quotes`, `/v1/quotes/summary`, `GET /v1/reviews`, `/v1/reviews/summary`, `GET /v1/schedule`, `GET /v1/overview` | 4.2 quotes, reviews, schedule, overview |
| 3b | `PUT /v1/customers/:id/notes`, `PUT /v1/jobs/:id/assignment`, `POST /v1/quotes/nudge`, `PUT /v1/reviews/:id/reply`, `POST /v1/payments/invoices/:id/remind` | 4.3, 4.1 `sms` |
| 4 | `GET /v1/insights/*`, `GET/PUT /v1/digest`, `POST /v1/insights/repeat/send` | 4.2 insights. Needs plan flag `insights` and Q2 approval |
| Deferred | `/v1/team/*`, `/v1/integrations/*`, `/v1/settings/*`, `/v1/plan/*` | ADR-0015 freezes new Team features. Settings and Plan reads can follow later. Do not build without a new approval |

Each Facade route:
- Has a role from the existing table (O owner, W write, R read) and a plan flag check where needed.
- Calls core through `CoreApiClient` only, with a 3 second timeout, no automatic retry on writes, and one retry on idempotent reads.
- Maps core errors: 401 or 403 from core becomes `502 CORE_AUTH` (a configuration bug, alert), 404 becomes `404 NOT_FOUND`, timeout or 5xx becomes `502 CORE_UNAVAILABLE`, 409 passes through as `409 CONFLICT` with `details`.
- Returns cursor pagination and never returns a core internal field the board does not show.
- Has zod schemas in `packages/contracts` for the Panel response and the core response.

### 5.3 What not to build

No cache layer, no GraphQL, no generic proxy, no background sync of core data into business tables, and no new Business tables for data that core already owns. Revisit only if measured latency forces it.

## 6. Wiring contract (`packages/contracts`)

- Extend `CoreApiClient` with typed methods for every route in section 4. Mark the Facade-only reads as required, not optional (`sendSms` stops being optional once core ships it).
- Add `core-internal.ts` with the zod schemas for each internal request and response. Core imports these to build responses, business imports them to parse.
- Add `panel-api.ts` schemas for new Facade responses (already used for the Native routes).
- Both service type-checks must fail if a field changes on one side only.
- Config: `CORE_API_URL`, `INTERNAL_SERVICE_TOKEN`, `INTERNAL_SERVICE_TOKEN_NEXT` (rotation) on business. `INTERNAL_SERVICE_TOKEN`, `INTERNAL_IP_ALLOWLIST` on core. Document all in both `.env.example` files.
- Token rotation: business sends the current token. Core accepts current and next. A rotation runbook goes in the ADR.

## 7. Security and privacy

- The service token is the only credential between the services. It is never logged and never sent to the browser.
- Core checks the org exists and is active, and every query filters by org.
- Personal data (names, phones, emails, addresses) only travels where section 4.2 shows it. No bulk export route in v2 except the customers CSV, which is owner only, audited, and deferred.
- Logs hold ids, route names and status codes. Never bodies, numbers or emails.
- All writes are idempotent and audited on both sides.
- Privacy Act 1988: the ADR records what personal data crosses the boundary, why, and for how long it is kept (no storage in business).
- Rate limits: per org on the internal API, to protect core from a runaway Panel.

## 8. Testing and verification

Core (`tradie-mate-api`):
- Route tests for every internal route: 401 without token, 403 from a blocked IP, 404 unknown org, cross-org isolation (data from org B never appears for org A), validation errors, idempotent replay returns the same result.
- Service tests for SMS rules (consent, quiet hours, rate limit, opt-out) and for `from-enquiry` (customer match by phone, no duplicate on replay).
- `npm run type-check`, `npm test`.

Business (`tradie-mate-business/api`):
- Route tests with a stubbed core: happy path, 401, 403, 404, 422, core timeout, core 5xx, core 409 passthrough, cross-tenant.
- Contract test: run business route handlers against the real core route handlers in process (no network) using the shared zod schemas.

End to end (needs Postgres and Redis, so run on a machine with the local stack):
- Script `scripts/e2e-panel-core.mjs`: start both services, create an enquiry through `/public/enquiries`, accept it, check a job exists in core, send a reply (SMS provider in test mode), read `/v1/customers`.
- Document the exact commands in the PR.

Always:
- `npm run check:migrations` when a migration is added.
- `/docs` renders and lists every new route.

## 9. Delivery plan

| Phase | Work | Gate |
|---|---|---|
| 0 | ADR-A (Internal API v2, amends ADR-0006/0007), ADR-B (Facade routes in scope, which phases) | Human approval |
| 1 | Core `from-enquiry`, `sms`, `payments/start`, plus shared schemas and the wiring contract. Business keeps current routes and drops the optional `sendSms` check | Enquiry accept and reply work end to end |
| 2 | Native gaps (5.1) and Facade phase 2: customers, payments, reports | Route tests and contract test pass |
| 3 | Facade 3a and 3b | Same |
| 4 | Insights and digest | Plan flag approved, Q2 answered |
| Later | Team, integrations, settings, plan | New approval |

## 10. Open questions

1. Amend ADR-0007, or write a new "Internal API v2" ADR that supersedes it? Recommendation: new ADR that links and supersedes the flags-only and read-only parts.
2. Which Facade phases does ADR-B approve? Recommendation: phases 2 and 3 now, phase 4 when Q2 and the `insights` flag are decided.
3. SMS provider limits and cost: who pays for texts beyond the plan allowance, and is there a per-org monthly cap?
4. Reply thread table: add it (scope approval) or keep one `repliedAt` for launch?
5. Domain DNS: use the Cloudflare DNS API, or ask the tradie to add records and check with a plain DNS lookup (no new provider use)?
6. OpenAPI: add `zod-to-json-schema` or move to zod 4?
7. Should core ever call business, besides the existing signed `POST /events/core` webhook? Recommendation: no.
8. Customers CSV export: in v2 or deferred?

## 11. Acceptance

- Both ADRs approved and signed off before code.
- Core serves every section 4.1 route, each with tests including cross-org isolation.
- Enquiry accept, reply and quote hand-off work against a real core in the end-to-end script.
- Every Facade route built in an approved phase has a role, a plan check, schemas in `packages/contracts`, and tests for core failure modes.
- No Panel UI file changed.
- No core table read directly by business code. No personal data in logs.
- Type-check and tests pass in contracts, core and business. Migration check passes.
- The skeleton spec section 6 and 7 tables are updated to show Live, Built or Deferred for each row.
