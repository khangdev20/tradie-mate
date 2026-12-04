# ADR-0044 — Single source of truth for pricing and state transitions, REST contract unification, and partner SDK-ready foundation

## Metadata

- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED & IMPLEMENTED`
- **Scope of impact:** Core API and DB, shared `packages/contracts`, mobile invoice/offline verification, and Business API contract-alignment checks. No Panel UI redesign and no published partner SDK package in this phase.
- **Related decisions:** [ADR-0040 payment integrity](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md), [ADR-0041 organisation tenancy](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017 delivery sequence](2026-12-01-launch-delivery-sequence.md), [ADR-0036 internal API](2026-12-02-internal-api-v2.md), [ADR-0007 Core outbox](2026-11-28-core-outbox-and-internal-entitlements-api.md).
- **Related specs:** [Schema review](../specs/2026-11-29-database-schema-review.md), [Panel API completion](../specs/2026-12-02-panel-api-completion-and-core-wiring.md).

## 1. Context & Problem to Solve

Phases 1 and 2 made tenant isolation, payment settlement, RLS, and storefront suspension durable. Three launch-adjacent gaps remain before Core is safe to expose as a partner-facing contract:

1. **Money and job state still have race and GST inconsistencies.** Online invoice creation goes through `createInvoice()` → `calculateInvoiceTotals()`, and offline `/sync` `CREATE_INVOICE` already calls that writer. The calculation itself still always applies AU 10% GST via `GSTService.calculateFromSubtotal()` and never stamps `invoices.gst_registered_at_issue` from `organisations.gst_registered`. Mobile offline helpers recalculate GST independently. `JobService.transitionStatus()` reads the current status, validates the transition in memory, then updates by `id` + `org_id` only. Concurrent transitions can both pass validation and overwrite each other; `jobs` has no optimistic `version` column.
2. **Public Core HTTP contracts are uneven.** Routes mix ad-hoc validation, `400` vs `422`, `{ success, data }` envelopes from the response wrapper, and Facade/internal cursor pages that already live in `packages/contracts`. Business Panel OpenAPI is further ahead. Without one exported OpenAPI 3.1 document and shared Zod schemas for money, jobs, customers and leads, partner SDK generation would invent a second contract.
3. **Partner integrations need dormant infrastructure, not a custom SDK product.** Enterprise customers will eventually need publishable lead keys, secret read keys, and outbound HMAC webhooks. Building hand-written SDK wrappers now violates YAGNI. The right preparation is RLS-protected `api_keys` / `webhook_endpoints` / `webhook_deliveries`, a narrow `/api/v1/partner/*` surface, Redis rate limits, and an OpenAPI file that `openapi-typescript` / `openapi-fetch` can consume later.

This phase authorises a limited ADR-0015 exception: one new Core route group (`partner`), three new Core logical tables (`api_keys`, `webhook_endpoints`, `webhook_deliveries`), and one additive `jobs.version` column. No new workspace, provider, billing tier, or published `@tradiemate/sdk` package. Team UI and CRM marketplace features remain out of scope.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Unify Core writers first, export the contract, keep partner surfaces dormant-ready

#### 2.1. Single source of truth for monetary calculation and optimistic job transitions

- Make `InvoiceService.calculateInvoiceTotals(items, options)` the only monetary calculator used by online `POST /invoices`, offline `/sync` `CREATE_INVOICE`, and any future lead-to-invoice path. Remove or thin any residual inline total math in sync handlers and keep mobile offline display helpers calling a shared formula exported from `packages/domain` or a contracts-adjacent pure module so app and API cannot diverge on cents rounding.
- Extend the calculator to accept `{ gstRegistered: boolean }` (and optional line discounts once the schema allows them). When `gstRegistered` is false, `gstCents = 0` and `totalCents = subtotalCents`. When true, keep the existing integer-cents 10% AU GST path. Persist `gst_registered_at_issue` on every newly created invoice from the issuing organisation’s current `organisations.gst_registered` inside the same create transaction. Do not recompute historical invoices when an org later toggles GST registration.
- Standardise line-item validation in one Zod schema: required description, positive finite quantity, non-negative integer `unitPriceCents`, optional unit, and optional discount fields with explicit reject rules (discount cannot exceed line total; percentages must be `0…100`; unknown discount kinds → `422`). Online and sync use the same schema.
- Add `jobs.version integer not null default 1`. Refactor `JobService.transitionStatus()` to validate the allowed transition graph, then perform one atomic update:

  ```sql
  UPDATE jobs
  SET status = $next, version = version + 1, <lifecycle timestamps>, updated_at = now()
  WHERE id = $id AND org_id = $orgId AND status = $expectedCurrent AND version = $expectedVersion
  RETURNING *;
  ```

  If zero rows return, re-read under tenant context and map to `409 Conflict` with code `JOB_VERSION_CONFLICT` (concurrent update) or `400 INVALID_JOB_TRANSITION` when the current status simply forbids the target. Keep `/sync` `UPDATE_STATUS` on the same service. Replace the sync path’s “server `updatedAt` newer than client timestamp” skip with version-aware conflict handling once the mobile client can send `expectedVersion` (until then, accept status-only CAS against the server’s current status and return conflict details the app can refresh).

#### 2.2. REST envelope, pagination, Zod schemas and OpenAPI 3.1 export

- Adopt one Core public error shape `{ error: { code, message, details? } }` with HTTP `422` for request validation, `409` for conflicts/idempotency clashes, `404` for missing tenant-scoped resources, and `403` for authz/scope failures. Keep `{ success, data }` only as a temporary compatibility adapter for existing mobile routes that already unwrap it; new `/api/v1/partner/*` routes and newly touched list endpoints emit `{ data, meta? }` without a `success` boolean. Document the dual-read period in the OpenAPI description and remove the adapter only after mobile clients ship the matching change (out of this ADR’s mandatory code if mobile is not updated in the same PR set).
- Standardise cursor pagination for Core list routes that partners or offline sync will reuse (`/jobs`, `/invoices`, `/customers`): opaque cursor, stable `order by (created_at, id)` or existing Facade order, `limit` capped (default 25, max 100), response `meta.nextCursor`. Reuse or extend the cursor helpers already used by Internal Facade / `packages/contracts` rather than inventing offset pages.
- Replace manual casts on Core money, job, customer and lead write/read bodies with Zod schemas owned in `packages/contracts` (or Core-local schemas re-exported there). Wire Fastify validation or explicit parse helpers so invalid bodies never reach services.
- Export deterministic `openapi.json` (OpenAPI 3.1) from those Zod schemas via the existing `zod-to-json-schema` approach used by Business Panel docs. Commit a generation script (for example `npm run openapi:core`) and a checked-in artifact under `packages/contracts` or `tradie-mate-api/docs/`. Do **not** publish an npm SDK, generate client wrappers into the monorepo, or add partner documentation microsites in this phase. The artifact must be enough for a later `openapi-typescript` / `openapi-fetch` consumer.

#### 2.3. Dormant partner API keys and outbound webhooks

- Add Core tables, all `org_id NOT NULL`, covered by the Phase 2 RLS pattern (`ENABLE` + `FORCE`, `USING`/`WITH CHECK` on `app.current_org_id`):

  | Table | Purpose |
  |---|---|
  | `api_keys` | `id`, `org_id`, `name`, `key_prefix`, `key_hash`, `key_type` (`publishable` \| `secret`), `scopes text[]`, `revoked_at`, `last_used_at`, timestamps. Store only a keyed hash (for example HMAC-SHA256 with a server pepper) of the full token. Display prefix like `pk_live_ab12` / `sk_live_cd34`. |
  | `webhook_endpoints` | `id`, `org_id`, `url`, `secret_hash` or encrypted secret material, `subscribed_events text[]`, `is_active`, `revoked_at`, timestamps. |
  | `webhook_deliveries` | `id`, `org_id`, `endpoint_id`, `event_id`, `event_type`, `payload jsonb`, `status`, `attempt_count`, `next_attempt_at`, `last_error`, `response_status`, timestamps. Unique on `(org_id, endpoint_id, event_id)` for idempotent delivery. |

- Implement API-key auth middleware for `/api/v1/partner/*` only. Resolve the key, verify hash, require `revoked_at IS NULL`, bind tenant via `withTenant(orgId)`, enforce scopes, update `last_used_at` asynchronously or on a sampled path, and rate-limit with Redis (fixed window per key and per IP). Session/JWT auth does not grant partner routes by default.
- Initial partner surface (readiness, not a marketplace):
  - `POST /api/v1/partner/leads` — publishable or secret key with `leads:write`; creates an org-scoped lead/customer+job intake using existing job/customer writers where possible.
  - `GET /api/v1/partner/jobs/:id` — secret key with `jobs:read` only. Publishable keys receive `403` with code `SCOPE_DENIED`.
- Hook outbound partner delivery into the existing transactional outbox dispatcher pattern without merging partner payloads into Business storefront events. On `job.created`, `job.completed`, and `invoice.paid` (and only when the org has an active endpoint subscribed to that type), write a delivery row in the same DB transaction as the domain change or via a narrowly typed outbox event that the worker expands into `webhook_deliveries`. Deliver HMAC-SHA256 signed JSON (`X-TradieMate-Signature`, timestamp, event id) with exponential backoff and a bounded attempt ceiling. Failed receivers leave the delivery retryable; successful 2xx marks delivered. Do not build a webhook management UI in this phase—seed/admin or internal/service endpoints are enough to configure fixtures.

**Advantages.** Online and offline invoices share GST registration behaviour; concurrent job updates fail closed; partners get a generated contract and dormant auth/webhook rails without a premature SDK product; ADR-0015 stays intact except for the three named tables and one route group.

**Trade-offs.** Mobile may need a short dual-envelope period and a version field on sync status payloads. Partner webhooks add dispatcher work and Redis dependency on the partner namespace. OpenAPI generation must stay schema-driven or it will rot.

**Risks and mitigations.** Migrate and verify on disposable DBs with RLS roles from ADR-0041. Keep partner routes disabled in production until keys exist (feature flag or empty-table fail-closed). Never log full API keys. Reuse outbox lease/backoff lessons from ADR-0041 rather than a second ad-hoc poller.

### Option B (considered) — Ship a hand-written TypeScript partner SDK and portal now

Faster first enterprise demo, but freezes an unproven API behind generated-looking wrappers, expands scope past ADR-0015, and duplicates OpenAPI as source of truth. Rejected as YAGNI.

### Option C (considered) — Fix GST and CAS only; defer contracts and partner tables

Smaller diff, but leaves Core unready for the next enterprise conversation and allows envelope drift to continue. Rejected because the requester explicitly needs SDK-ready foundation without building the SDK.

## 3. Pre-Decision Human Accessibility & UX Audit

N/A — Backend/infra and API contract work. No Panel, web, or mobile visual redesign is in scope. If a follow-up mobile PR adapts envelope or job-version handling, that PR must run the normal mobile a11y checks (status announcements for `409` refresh, intact touch targets on retry).

## 4. Verification Plan

- [x] Migrate disposable Core DB: `jobs.version` default/backfill, three partner tables with RLS `FORCE`, runtime role grants matching ADR-0041 inventory. Confirm absent org context hides `api_keys` / webhook rows; cross-org inserts fail `WITH CHECK`.
- [x] Unit/integration: `calculateInvoiceTotals` with `gstRegistered true|false` produces matching cents; `createInvoice` and `/sync` `CREATE_INVOICE` persist identical totals and `gst_registered_at_issue` for the same payload and org GST flag; discount validation rejects oversize discounts with `422`.
- [x] Concurrent `JobService.transitionStatus()` (two parallel requests, same job, same expected status/version): exactly one `200`/`2xx`, the other `409 JOB_VERSION_CONFLICT`; final status and version match the winner. Cover illegal transitions still returning `400`.
- [x] Contract tests: Zod schemas reject invalid money/job/customer/lead bodies with `422`; list routes return cursor `meta.nextCursor` without offset; generated `openapi.json` validates as OpenAPI 3.1 and lists partner paths plus error schemas.
- [x] Partner auth: `pk_live_…` with `leads:write` succeeds on `POST /partner/leads` and receives `403 SCOPE_DENIED` on `GET /partner/jobs/:id`; `sk_live_…` with `jobs:read` succeeds on job read; revoked key fails immediately; Redis rate limit returns `429`; RLS isolates keys per org.
- [x] Outbound webhooks: configuring an endpoint and completing a job/invoice fixture enqueues a delivery; receiver verifies HMAC-SHA256 over the signed payload; `5xx`/timeout schedules retry with backoff; duplicate event id does not double-deliver.
- [x] Workspace gates: Core `type-check` + full tests; mobile `type-check` / lint / tests if sync or invoice clients change; Business API contract smoke only if shared contracts exports change. No web UI → no Playwright a11y snapshot required for this ADR.

### Verification results (2026-12-05)

- Disposable Core DB `tm_core_phase3`: migrations `0000`–`0014` applied (`0014_phase_3_partner_foundation`). `jobs.version` NOT NULL default 1; partner tables RLS ENABLE+FORCE; absent org context returns 0 rows; cross-org `api_keys` insert blocked (`42501` / RLS policy).
- OpenAPI 3.1 artifact: `packages/contracts/openapi/core.openapi.json` (regenerated via `npm run openapi:core`).
- Core: **183 passed** / 0 failed / 0 skipped (type-check clean).
- Mobile: **95 passed** / 0 failed; lint **0 errors / 41 warnings**; type-check clean.
- Business API: **54 passed** / 0 failed / **4 skipped**; type-check clean.
- Contracts + domain type-check clean.

## 5. Human Sign-off

- **Decision:** `APPROVED` — Option A
- **Approver:** Product / engineering owner (chat approval 2026-12-05)
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:** Includes ADR-0015 exception for Core tables `api_keys`, `webhook_endpoints`, `webhook_deliveries`, column `jobs.version`, and route group `partner`, plus the temporary dual-envelope compatibility period in §2.2. Implementation and verification completed the same day. Numbered **ADR-0044** (not 0042/0043) to avoid colliding with the Business Panel gaps ADR-0042 and editor wiring ADR-0043.
