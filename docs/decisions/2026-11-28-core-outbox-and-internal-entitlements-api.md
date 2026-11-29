# ADR-0007: Core adds an outbox table, a worker that sends HMAC-signed webhooks, and an internal API to read entitlement for the business service

## Metadata
- **Created:** 2026-11-28
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api` (new `outbox` schema, outbox service, `outbox-dispatch` queue in `src/queues/worker.ts`, route `/internal/orgs/:id/entitlements`, `upsertTradieSubscription` + the event-emitting points), `packages/contracts` (reusing the existing event + HMAC), one new Drizzle migration. Does **not touch** `tradie-mate-business/*` (the receiving side already has its shell from ADR-0006), `tradie-mate-web`, `tradie-mate-app`.
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md` (the Entitlement sync section) and `docs/decisions/2026-11-28-business-website-service-architecture.md` (ADR-0006, APPROVED) — this ADR implements the **core side** of the mechanism settled in ADR-0006.

---

## 1. Context & Problem to solve

ADR-0006 settled: the website/business service is a separate service, with a separate DB, syncing entitlement **one-way** from core through an **outbox + HMAC-signed webhook**, plus an **internal API** for business to pull entitlement when the cache is empty/stale. ADR-0006 only built the receiving side's shell (`packages/contracts`, `tradie-mate-business/worker`, `entitlements_cache`). This ADR does the **sending side in core**.

The relevant current state of core:
- Entitlement is tied to **`tradieId`** (`src/services/entitlement.service.ts`, tables `tradie_subscriptions`, `plan_entitlements`, `entitlement_overrides`). **Core has no unified `org_id` yet.** The current organisation layer is `tradie_groups` (`src/db/schema/teams.ts`): a `tradieGroups.id` + an owner is a tradie.
- The Stripe webhook enters at `src/routes/webhooks/stripe.ts` and `stripe-billing.ts`, calling `upsertTradieSubscription()` (`src/services/billing-webhook.service.ts`). This function updates `tradie_subscriptions` **outside a transaction**.
- There is already an **inbox** pattern for incoming webhooks (`src/services/webhook-inbox.service.ts`, table `raw_webhooks`) and an HMAC sign/verify set (`WebhookSignatureVerifier`). `packages/contracts` also already has `signPayload`/`verifySignature` and zod events.
- The background worker is a single-process BullMQ (`src/queues/worker.ts`), registering repeatable jobs with `upsertJobScheduler` (already has `licence-schedule`, `webhook-replay`).
- Migrations are via `drizzle-kit`, using `DIRECT_DATABASE_URL`.

Questions to decide:
1. What does `org_id` in the `entitlements.changed {org_id}` event map to in core?
2. Where to write the outbox **in the same transaction** as the data change, when `upsertTradieSubscription` runs outside a transaction?
3. How does the worker send the webhook, retry and guarantee "may arrive late, but is never lost"?
4. How is the internal API protected?

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): An `outbox` table written in the same transaction, an `outbox-dispatch` queue that sends HMAC-signed webhooks with backoff, an internal API protected by a service token + HMAC

**Technical description**

**(a) `org_id` = `tradie_groups.id`, with "solo = an implicit group".**
Core unifies the organisation concept around `tradie_groups`. Each tradie, when needed (buying the add-on/Business), has exactly one `tradie_groups` owned by themselves; a solo tradie is still a one-member group. The `org_id` in every event = `tradie_groups.id`. Entitlement is still computed by the owner's `tradieId` in this phase (no change to `entitlement.service.ts`); the function `resolveOrgEntitlements(orgId)` maps owner → `getEffectiveEntitlements(ownerTradieId)` then flattens to `flags`. When Business per-seat arrives, only `resolveOrgEntitlements` changes, the event contract stays the same.
> No new `organisations` table in this ADR, to avoid a large refactor across core. Noted that this is a stepping stone; a full org table is a separate ADR if/when Business per-seat needs it.

**(b) The `outbox` table (a new Drizzle migration), written in the same transaction.**

```ts
// src/db/schema/outbox.ts
export const outboxStatusEnum = pgEnum('outbox_status', ['pending', 'sent', 'failed'])

export const outbox = pgTable('outbox', {
  id:          uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId:       uuid('org_id').notNull(),
  type:        varchar('type', { length: 80 }).notNull(),   // matches EVENT_TYPES in @tradiemate/contracts
  version:     integer('version').notNull(),                // monotonic per org
  payload:     jsonb('payload').notNull(),                  // CoreEvent validated by zod
  status:      outboxStatusEnum('status').default('pending').notNull(),
  attempts:    integer('attempts').default(0).notNull(),
  lastError:   text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).default(sql`now()`).notNull(),
  createdAt:   timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  sentAt:      timestamp('sent_at', { withTimezone: true }),
}, (t) => [
  index('outbox_dispatch_idx').on(t.status, t.nextAttemptAt),
  unique('outbox_org_version_type_idx').on(t.orgId, t.version, t.type),
])
```

- An `org_versions (org_id pk, version int)` table keeps the monotonic version per org. `OutboxService.emit(tx, {orgId, type, payloadBuilder})` increments the version within the same `tx` then inserts the outbox row.
- `upsertTradieSubscription` is wrapped in `db.transaction(async (tx) => { ...update tradie_subscriptions...; await OutboxService.emit(tx, {orgId, type:'entitlements.changed', ...}) })`. Rolling back the transaction means no event — "never lost, may arrive late".
- Other event-emitting points share `OutboxService.emit`: `document.checked`/`document.expired` (the OCR worker + licence-schedule), `member.added`/`member.removed` (teams), `review.added` (reviews), `account.deleted` (account deletion). This ADR **only requires** wiring `entitlements.changed`; the other events are wired gradually per phase, but `OutboxService` and the schema must be ready for all of them.

**(c) The `outbox-dispatch` queue in `src/queues/worker.ts`.**
- Add a repeatable job (like `webhook-replay`), on a ~10s cycle: take a batch of `status='pending' AND next_attempt_at <= now()` by `createdAt`, and for each row:
  - Build the JSON body, sign it with `signPayload(body, OUTBOX_WEBHOOK_SECRET)` (`@tradiemate/contracts`), POST to `BUSINESS_WEBHOOK_URL` with an `X-TradieMate-Signature` header.
  - 2xx → `status='sent', sentAt=now()`. Error → `attempts++`, `nextAttemptAt = now() + backoff(attempts)` (e.g. 10s, 30s, 2m, 10m, 1h, capped at 6h), `lastError`. No cap on attempts (stays `pending`) so it is "never lost"; after N attempts it logs a warning but still retries.
- The nightly reconcile (called from the business side) uses the same `org_versions` data; this ADR provides the read endpoint, the reconcile logic lives in the business worker (ADR-0006).

**(d) Internal API `GET /internal/orgs/:id/entitlements`.**
- A new Fastify plugin, prefix `/internal`, **not** using the user auth middleware. Protected in two layers:
  1. An `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` header compared in constant time.
  2. (Optionally enabled via env) only allowing internal IP/CIDR.
- Returns `{ orgId, version, flags }` from `resolveOrgEntitlements(orgId)` + `org_versions.version`. 404 if the org does not exist. Basic rate-limit.
- Adds required env vars (Zod in `src/config/env.ts`): `OUTBOX_WEBHOOK_SECRET` (>=32 chars), `BUSINESS_WEBHOOK_URL` (url), `INTERNAL_SERVICE_TOKEN` (>=32 chars). Added to `.env.example`.

**Pros**
- Atomic: the data change and the event are in one transaction → never out of sync.
- Reuses existing infrastructure: BullMQ repeatable, the inbox pattern, HMAC in `packages/contracts`. Little new surface.
- No refactor of core entitlement; `org_id` is a clear stepping stone, with a stable contract for business.
- Idempotent + monotonic version on both sides: resends/out-of-order arrivals are harmless.

**Cons / Trade-offs**
- `org_id = group id` is temporary; Business per-seat later needs an ADR for a real org table.
- The 10s queue polling adds a small DB load; acceptable, with the index `(status, next_attempt_at)`.
- Wrapping `upsertTradieSubscription` in a transaction changes the call signature (passing `tx`); 4 call sites in the two Stripe routes must be edited.

**Risks & Mitigations**
- *Internal API exposing entitlement*: service token + constant-time comparison + optional IP allowlist + rate-limit + log. No PII returned, only flags.
- *Webhook never succeeding*: backoff with a cap, stay `pending` so nothing is lost, warn after N attempts, the nightly reconcile catches the drift.
- *Versions racing*: increment the version in the same transaction + unique `(org_id, version, type)` blocks duplicates.
- *Secret misconfigured*: Zod validates env at startup, the process exits if missing/wrong (following the existing `env.ts` pattern).

### Option B (Alternative considered): Business listens to the Stripe webhook itself, drop the outbox
- **Why not chosen:** ADR-0006 already ruled it out — two places interpreting the same subscription drift easily; core loses its role as the single source of truth.

### Option C (Alternative considered): Create a full `organisations` table right now
- **Why not chosen:** a refactor across entitlement/teams/subscriptions, high risk, outside the "add outbox + internal API" scope. Using `tradie_groups.id` as `org_id` gives the same result in this phase, saving the org table for a separate ADR when per-seat needs it.

### Option D (Alternative considered): Call the business webhook inline in the Stripe request (no queue)
- **Why not chosen:** the Stripe request would depend on business being up; slowness or a network error would break billing processing. The outbox + queue separate the two concerns.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`. This ADR only adds schema, a service, a queue and one internal API; there is no interface or user interaction. The UI touchpoint of the add-on purchase flow ("Activating") was handled in ADR-0006 section 3, not repeated here.

---

## 4. Verification Plan
- [ ] Unit: `OutboxService.emit` increments the version correctly, inserts a payload valid against zod (`@tradiemate/contracts`).
- [ ] Integration: updating the subscription + writing the outbox in the **same transaction**; force an error midway → rollback → no outbox row (atomicity).
- [ ] Integration: the `outbox-dispatch` queue sends, receives 2xx → `sent`; receives 5xx → `attempts++`, `next_attempt_at` pushed back by backoff; no row lost.
- [ ] Integration: `GET /internal/orgs/:id/entitlements` — missing/wrong token → 401; correct token → `{orgId, version, flags}`; no such org → 404.
- [ ] Idempotency: the same (org, version, type) is not inserted twice (unique constraint).
- [ ] `npm run type-check` and `npm test` (vitest) in `tradie-mate-api` are green. Build `@tradiemate/contracts` first to resolve types.
- [ ] Migration runs clean: `npm run db:migrate` with `DIRECT_DATABASE_URL`; check `outbox` + `org_versions` are created correctly.
- [ ] `.env.example` updated with the three new vars; `env.ts` Zod blocks when they are missing.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Approval date:** `2026-11-28`
- **Notes / Attached conditions:** Settled at approval:
  1. **Use `tradie_groups.id` as `org_id`** (stepping stone, Option A). A real `organisations` table saved for a separate ADR when Business per-seat needs it.
  2. This phase **only wires the `entitlements.changed` event**; the other events (`document.*`, `member.*`, `review.added`, `account.deleted`) wired later, but `OutboxService` + the schema are ready for all.
  3. Protect the internal API with a **service token + HMAC** (required), with an optional IP allowlist via env.
