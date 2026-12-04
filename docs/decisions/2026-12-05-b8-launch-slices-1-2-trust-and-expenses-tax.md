# ADR-0047: B8 launch Slices 1–2 — trust fixes, expenses, and tax report

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app` · `tradie-mate-api` · `packages/contracts` · (`packages/domain` for GST only; no formula change)
- **Related spec:** `docs/specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md`
- **Related:** ADR-0015 B8; B8 launch-readiness audit (2026-12-05); ADR-0042 / ADR-0044 (GST SSoT); `expenses` table in `org-payments`
- **Numbering note:** Issued as **ADR-0047** (not 0045/0046). ADR-0045 is Panel UI sync; ADR-0046 is CI.

---

## 1. Context & Problem to Solve

ADR-0015 B8 requires finishing Quotes, Tax report, Expenses, and Customers before opening new feature areas. The 2026-12-05 audit found that several mobile screens **invent money** (hardcoded dollars, fake “sent” / “paid” / Xero export), that offline invoice creation **queues `CREATE_INVOICE` while `saveOfflineInvoice` is a no-op**, and that Expenses / Tax report UIs are mock-only while Core already has an `expenses` table and BAS aggregation in `InternalFacadeService.reports`.

Constraints (ADR-0015):
- **No** new Core route group, logical table, or external provider.
- **Additive column** on existing `expenses` (`deleted_at`) is approved for Slice 2 soft-delete (see sign-off).
- GST for persisted money is Core-only (`GSTService` → `@tradiemate/domain`).
- Slice 4 (Quotes write path), Xero, receipt OCR, and Stripe Connect onboarding are **out of scope** for these slices.

This ADR covers **Slice 1** (trust / honesty on the app) and **Slice 2** (expense CRUD + tax report on real Core data).

---

## 2. Proposed Options & Trade-offs

### Option A (Approved): Honest UI first, then expenses + tax under `earnings`

#### Slice 1 — Trust fixes (app only)

| Screen / entry | After the change |
|---|---|
| **`CashPaidScreen`** | Remove from navigators. Delete file if nothing imports it. |
| **`PayOptionsScreen`** | Remove from navigators. On **`PaymentScreen`**, remove “Other ways to pay”. Cash stays via `POST /payments/record-cash`. Delete file if unused. |
| **`BacklogScreen`** | Remove from `JobsNavigator`. Design catalog → Invoices list. Delete file if unused. |
| **`TaxReportScreen`** | Until Slice 2: **“Tax report is not available yet”** — no amounts, no Share / Xero. |
| **`QuoteScreen`** | **“Quotes are coming soon”** — no fake send/save success. |
| **Offline invoice** | **A2 block (interim):** if offline, do not queue `CREATE_INVOICE`; plain-language alert. |

#### Tracked launch gaps (offline — interim A2)

| Gap | Interim | Follow-up | Trigger to reopen |
|---|---|---|---|
| Offline invoice create | Block with message; never claim queued/saved | Restore local persistence (“Waiting to send”); survive restart; never claim sent until Core confirms | WatermelonDB (or equivalent) works again on current RN; offline invoice ADR/task opened |
| Offline expense create (Slice 2) | Same block pattern | Same persistence follow-up for expenses | Same trigger as invoice offline restore |

#### Slice 2 — Expenses + tax (approved constraints)

- **Route group:** existing **`earnings`**.
- **Table:** existing `expenses` + additive nullable **`deleted_at`** (soft delete). `DELETE` sets `deleted_at`; lists and BAS **exclude** deleted rows; audit stores **full row snapshot**.
- **GST:** explicit labelled **`gstClaimable`** toggle on Add Expense (no hidden default). “Estimated GST (guide only)” is display-only. Core computes and stores `gstCents`; **ignores any client GST value**.
- **Roles:**
  - `GET /earnings/tax-report`: **OWNER ONLY** (manager → **403**, same idea as Panel Reports).
  - Expenses: manager may **create and list**; manager **never** sees tax totals.
  - `tradie`: no create/delete/tax.
- **Endpoints:** `GET/POST /earnings/expenses`, soft `DELETE /earnings/expenses/:id`, `GET /earnings/tax-report`.
- Contracts + loopback two-org / GST / idempotency / role tests.

#### Offline invoice — options (Slice 1)

| | **A1 — Real local persistence** | **A2 — Block offline create (approved interim)** |
|---|---|---|
| Behaviour | Persist draft; “Waiting to send” | Alert; no queue |
| Pros | Field use offline | Smallest; no false ledger |
| Cons | Needs working local DB | No offline invoice until restore |
| Status | **Follow-up** (tracked gap above) | **Ship in Slice 1** |

### Option B: Expenses under `payments` — not chosen (couples bookkeeping to settlement).

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Unavailable / coming-soon / offline-blocked: clear title + message; polite live region only after user action failures.
- `gstClaimable`: explicit labelled switch; estimate line **“Estimated GST (guide only)”**.
- Tax report (Slice 2): owner-only; period labelled; disclaimer “guide only, not tax advice”.
- Soft-delete confirm: named action, focus restore.

### 3.2. Keyboard & Navigation
- No dead ends after removing PayOptions/CashPaid; PaymentScreen footer = real actions only.

### 3.3. Visual, Cognitive & Motor
- Touch targets ≥ 44×44 (prefer 48). State not by colour alone. Respect Reduce Motion.

---

## 4. Verification Plan
- [ ] Slice 1: `tradie-mate-app` type-check, lint, tests — then **STOP** for human “continue”.
- [ ] Slice 2: API type-check + disposable loopback DB tests; app wiring tests; contracts.
- [ ] Device checks: airplane Generate Invoice; Tax unavailable; Quotes coming soon; no fake QR/PayID path.
- [ ] N/A Playwright web.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Date approved:** `2026-12-05`
- **Notes / Attached conditions:**
  1. Renumber from proposed 0045 → **ADR-0047** (0045 = Panel UI sync; 0046 = CI).
  2. **Tax report OWNER ONLY** (`GET /earnings/tax-report`); manager 403. Manager may create/list expenses but never sees tax totals. Tradie: no create/delete/tax.
  3. **No hard delete.** Additive migration: nullable `deleted_at` on `expenses`; DELETE sets it; lists + BAS exclude deleted; audit with full row snapshot.
  4. **`gstClaimable`** explicit labelled toggle; “Estimated GST (guide only)”; Core computes/stores `gstCents`, ignores client GST.
  5. Offline invoice **A2 block** is interim; tracked launch gap + follow-up “restore local persistence” and trigger. Same for offline expense create.
  6. **Slice 1 first**, own commits; after Slice 1 run app type-check/lint/tests and **STOP** until “continue” for Slice 2.
  7. Delete orphaned CashPaid / PayOptions / Backlog files only if grep shows no imports; else leave unregistered.
