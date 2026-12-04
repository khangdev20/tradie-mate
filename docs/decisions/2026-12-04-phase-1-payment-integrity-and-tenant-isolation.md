# ADR-0040: Enforce tenant isolation and activate the payment ledger

## Metadata

- **Date created:** 2026-12-04
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** Core API, Core database, mobile invoice and POS flows, and Business API integration verification.
- **Related spec:** [Database schema review](../specs/2026-11-29-database-schema-review.md) and [Feature Guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions:** [ADR-0010 schema alignment](2026-11-29-schema-alignment-both-databases.md), [ADR-0013 session profiles](2026-11-30-auth-step-2-session-profiles.md), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017 launch sequence](2026-12-01-launch-delivery-sequence.md), and [ADR-0036 internal API](2026-12-02-internal-api-v2.md).

## 1. Context & Problem to Solve

The `fb23295` audit found that an authenticated profile can differ from the tenant used in a query. Invoice creation accepts job and customer IDs without verifying their tenant. The enquiry fallback can match a customer already assigned to a different organisation with the same owner.

The app's signature screen currently uses a settlement endpoint online and queues `PAY_INVOICE` offline before the customer reaches the payment screen. Both paths can mark a card invoice paid without Stripe confirmation. Stripe Terminal tokens and PaymentIntents use the platform account context. The append-only ledger exists, while `PaymentService` currently updates invoices and writes payment events separately. Stripe billing can acknowledge a delivery before storing the event, and the two webhook routes use separate deduplication keys.

The requester confirmed that the database has no production data and approved clean-break schema and client contract changes. ADR-0015 retains direct charges to the tradie's connected account and a zero TradieMate fee. This work uses the current Stripe accounts, database, and worker.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Require tenant context and settle payments through one transaction

**1. Tenant and session enforcement**

- Default `AUTH_REQUIRE_PROFILE` to enabled (`1`). Require a current session profile with an active organisation and a valid role on authenticated Core business routes. Sign-in, onboarding recovery, session endpoints, public customer links, health checks, internal service calls, and signed provider webhooks retain their current entry-point authentication rules. Profile changes during a write continue to follow ADR-0013.
- Scope the affected customer, job, invoice and payment reads and writes to the resolved organisation. Derive the tenant from the authenticated profile or the validated internal service context. Use `tradie_id` for attribution where the schema still requires it. Assign the tenant when creating jobs and customers used by these flows, including offline sync and enquiry acceptance. Bind mobile offline actions to the profile and org that created them so a later switch cannot replay them in another org.
- Verify `jobId` and any supplied `customerId` against the active org before creating an invoice through the online or offline path. Enforce same-org links with composite foreign keys for the affected job/customer/invoice relationships. Return `404` when a referenced record is unavailable in the active org. Restrict the enquiry's owner-based fallback to customers with `org_id IS NULL`. An atomic claim of a SQL-NULL legacy customer must recheck the tenant if a concurrent request wins.
- Add `del()` to Redis test doubles that exercise successful email login. Preserve actual Redis behavior in production code.

**2. Card verification and connected-account routing**

- Require an explicit supported manual method on `PATCH /invoices/:id/paid` and offline `PAY_INVOICE`. Allow cash and manually reported bank transfer. Reject card, Stripe and unknown methods with `400` or `422`. Keep `/payments/record-cash` and `RECORD_CASH_PAYMENT` as cash-specific entry points. Route signature capture through a tenant-checked invoice signature operation and matching offline action. Saving a signature advances the user to payment and leaves the payment status unchanged.
- Resolve the connected account through `payment_provider_accounts.org_id`. Link the account through the existing Connect setup and use the same mapping for Terminal tokens, PaymentIntent creation and retrieval, and payout selection. A missing or unavailable mapping blocks card operations for that org. Keep SaaS subscription and template Checkout on their existing billing integration. [Stripe Terminal and Connect](https://docs.stripe.com/terminal/features/connect)
- Reserve or recover the open `payment_attempts` row before calling Stripe. Reuse its recorded intent and a stable Stripe idempotency key derived from the reserved attempt. Treat Stripe's actionable and processing states as open, using the existing internal `created` and `processing` states for the open-attempt constraint. If the result of a prior Stripe request is unknown, recover it before issuing a replacement. Keep network calls outside long-running DB transactions. [Stripe PaymentIntents](https://docs.stripe.com/payments/payment-intents) · [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Route signed Stripe webhooks, `/payments/confirm`, and `/payments/reconcile` through `verifyAndSettleStripePayment`. Require a succeeded intent, exact `metadata.invoice_id`, matching amount received and currency, and the connected account bound to the stored attempt and org. Use scoped retrieval for client confirmation and reconciliation. Check the signed event account for a webhook. Log a structured warning on verification failures using record IDs and mismatch categories. Route the internal invoice payment starter through the same attempt service.

**3. Ledger, webhook durability and invoice idempotency**

- Use one DB transaction for ledger entry, invoice state and paid cents, card attempt state, and `payment_events`. Lock the invoice before applying the settlement and let unique keys enforce a single posting for each Stripe intent or manual settlement. A replay of an already settled intent returns the committed invoice. A different successful intent against a settled invoice is recorded for investigation through the durable webhook record without rewriting the original settlement or posting it twice. Record a distinct manual bank-transfer ledger kind. Keep receipt, notification, and signature-object upload outside the settlement transaction.
- Verify the original Stripe payload and durably insert into `raw_webhooks` before acknowledging either route. Use the shared `(provider, event_id)` uniqueness key. Process accepted events through one dispatcher with a concurrency-safe claim and retry using the existing webhook replay worker. Couple billing effects and processing state in the DB transaction so a crash after applying an event cannot repeat its effects. A failed persistence returns a retryable HTTP error. [Stripe webhook delivery](https://docs.stripe.com/webhooks)
- Require `Idempotency-Key` on `POST /invoices`. Scope it to org and operation, bind it to the normalized request, and persist the HTTP status and response in `idempotency_keys` with the invoice and its lines. Replay the original response for the same request and use `409` for a different request body under the same key. Keep PDF generation outside the transaction and make the existing PDF lookup the source for eventual document availability. Reuse invoice validation and monetary calculation in the offline creation path. Have the mobile invoice screen retain the key across retry attempts for the same payload.

**Advantages.** Database constraints protect tenant relationships and financial writes from concurrent requests. Ledger entries explain why an invoice became paid. The existing PostgreSQL and BullMQ infrastructure handles delivery and replay.

**Trade-offs.** The API and mobile app need coordinated rollout because invoice creation requires a key and the signature flow moves to a signature-specific operation. POS requires a connected account linked to the active org. Confirming an uncertain payment can take until the next successful status check. Existing test fixtures need to create valid session profiles and tenant relationships.

**Risks and mitigations.** Run migrations and rebuild fixtures against disposable databases. Exercise the mobile signature-to-POS and offline cash flows through their normal entry points. Verify settlement against the same connected account used at creation. Preserve an explicit pending-confirmation state when the payment result is unknown.

### Option B (Alternative considered) — Add checks to the existing routes independently

Individual route checks reduce immediate exposure. This option leaves invoice state and ledger writes vulnerable to partial commits, and the two Stripe webhook endpoints still need a shared durable record to deduplicate deliveries across routes.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Keep semantic headings and labeled actions in the existing mobile invoice, signature, and payment screens. Give icon-only actions accessibility labels and expose disabled and busy states to VoiceOver and TalkBack.
- Announce when the signature was saved, when cash was queued offline, and when card payment is pending confirmation or confirmed. Distinguish each status in the visible text as well. Preserve the signature interaction and its existing alternatives or affordances.

### 3.2. Keyboard & Navigation

- Keep logical focus order through invoice creation, signature, and payment for hardware keyboard and switch navigation. Maintain visible focus, keep focus within modal alerts, and return focus to the triggering action when the alert closes. No keyboard shortcuts are needed.
- Preserve the invoice draft and captured signature on recoverable errors. After a timeout, the user can return to the invoice and check the same attempt. Keep the org-change prompt before writing under a different profile.

### 3.3. Visual, Cognitive & Motor

- Meet WCAG AA contrast. Keep controls at least `44 × 44` points and field-facing primary actions at least `48 × 48` points. Pair color with text for pending, confirmed, offline and error states.
- Respect system reduced-motion settings on mobile and `prefers-reduced-motion` on any affected web surface. Any existing payment animation must have a static equivalent for the status it communicates.

## 4. Verification Plan

- [x] Migrate clean disposable Core and Business databases. Verify the same-org foreign keys, unique open attempt, unique provider event, and append-only ledger constraints.
- [x] Run TypeScript checks for all workspaces, including the separately installed React Native app. Run mobile lint and tests for the changed flows.
- [x] Run all Core and Business suites, including API, worker and panel and the opt-in Core C1/session-profile suites with disposable PostgreSQL and Redis. Report pass, fail and skipped counts.
- [x] Add Fastify and PostgreSQL integration coverage for default profile enforcement, onboarding exceptions, cross-org invoice job/customer IDs, enquiry fallback, rejection of card attempts through both manual routes, and same-key invoice replay and conflict behavior.
- [x] Test concurrent signed webhook and client confirmation against one real DB transaction with a controlled Stripe response. Assert one ledger entry and one event, then simulate a late transaction failure and assert rollback across all writes. Cover amount, currency, metadata, and connected-account mismatches, plus cash and bank transfer.
- [x] Exercise lost-response intent recovery and replay the same Stripe billing event against both routes. Confirm acknowledgement with a durable inbox row and retry after processing fails.
- [x] Check mobile status announcements, the primary payment touch target, status retry and offline cash with component tests. Exercise offline signature capture through its Core API integration test.
- [ ] Verify the Terminal token and test payment on the selected connected account in a configured Stripe sandbox. Verify the native reader and manually check screen reader focus on a device. The local Stripe configuration did not provide a usable sandbox fixture and the Stripe connection requested reauthentication.

Final automated run on 2026-12-04 recorded 167 Core, 92 mobile, 54 Business API, 7 Business Worker and 47 Business Panel tests passing. No tests failed or were skipped in these suites. Core applied all 13 migrations on a fresh PostgreSQL 15.17 database and a second migration run succeeded. The local seed created one customer, three jobs and two invoices with an assigned organisation. Mobile lint reported zero errors and 41 warnings. The iOS Simulator build succeeded with signing disabled.

## 5. Human Sign-off

- **Decision:** `APPROVED`, Option A
- **Approver:** Project requester, in chat
- **Date approved:** 2026-12-04
- **Notes / Attached conditions:** Clean-break refactoring against databases with no production data. Execute the verification plan across Core, mobile, and Business and report migration and test results.
