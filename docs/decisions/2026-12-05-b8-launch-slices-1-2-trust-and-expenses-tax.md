# ADR-0045: B8 launch Slices 1–2 — trust fixes, expenses, and tax report

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: PENDING_HUMAN_APPROVAL`
- **Scope of impact:** `tradie-mate-app` · `tradie-mate-api` · `packages/contracts` · (`packages/domain` for GST only; no formula change)
- **Related spec:** `docs/specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md`
- **Related:** ADR-0015 B8; B8 launch-readiness audit (2026-12-05); ADR-0042 / ADR-0044 (GST SSoT); `expenses` table in `org-payments`

---

## 1. Context & Problem to Solve

ADR-0015 B8 requires finishing Quotes, Tax report, Expenses, and Customers before opening new feature areas. The 2026-12-05 audit found that several mobile screens **invent money** (hardcoded dollars, fake “sent” / “paid” / Xero export), that offline invoice creation **queues `CREATE_INVOICE` while `saveOfflineInvoice` is a no-op**, and that Expenses / Tax report UIs are mock-only while Core already has an `expenses` table and BAS aggregation in `InternalFacadeService.reports`.

Constraints (ADR-0015):
- **No** new Core route group, logical table, or external provider.
- GST for persisted money is Core-only (`GSTService` → `@tradiemate/domain`).
- Slice 4 (Quotes write path), Xero, receipt OCR, and Stripe Connect onboarding are **out of scope** for these slices.

This ADR covers **Slice 1** (trust / honesty on the app) and **Slice 2** (expense CRUD + tax report on real Core data). Implementation starts only after human approval.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Honest UI first, then expenses + tax under `earnings`

#### Slice 1 — Trust fixes (app only)

| Screen / entry | After the change |
|---|---|
| **`CashPaidScreen`** | Remove from `InvoicesNavigator` and `JobsNavigator`. Delete or leave file unreferenced. No production navigation targets it. Design catalog row “Collect payment (cash)” points at **`PaymentScreen`** (or is removed). |
| **`PayOptionsScreen`** (fake QR / PayID / link) | Remove from both navigators. On **`PaymentScreen`**, remove the control that navigates to `PayOptions` (`PaymentScreen.tsx` today). Cash stays on **`PaymentScreen`** via existing `POST /payments/record-cash`. |
| **`BacklogScreen`** (mock “Money owed”) | Remove from `JobsNavigator`. Design catalog “Money owed” navigates to the real **Invoices** list (`InvoiceListScreen`), not invented totals. No replacement ledger UI in Slice 1. |
| **`TaxReportScreen`** | Keep the route. Replace hardcoded `YEAR` figures and Share / “Send to Xero” with a single empty-style state: **“Tax report is not available yet”** — no amounts, no export. Slice 2 replaces this with live data. |
| **`QuoteScreen`** | Replace fake draft/sent banners and editable mock quote with **“Quotes are coming soon”** (no send/save that claims success). Stack route may remain for catalog deep links. |
| **Offline invoice** | **Recommend block** (see Option comparison below): if offline, do not call `saveOfflineInvoice` / do not enqueue `CREATE_INVOICE`; show plain language that creating an invoice needs a connection. Online path unchanged. |

#### Slice 2 — Expenses + tax on real data

- **Route group:** extend existing **`earnings`** (`tradie-mate-api/src/routes/earnings`).
  - **Why not `payments`:** `payments` is settlement (Stripe Terminal, cash confirm, reconcile). Expenses and BAS are reporting / bookkeeping, already adjacent to `GET /earnings/stats`.
  - **Why not a new group:** ADR-0015 B3.
- **Table:** existing `expenses` only (`supplier`, `amountCents`, `gstCents`, `currency`, `spentOn`, `jobId`, `receiptFile`). No category column in schema today — **do not invent one in Slice 2** (see open questions).
- **GST:** client sends **total including GST** (`amountCents`) and optional **`gstClaimable`** (boolean). Core sets `gstCents` via `GSTService.calculateFromTotal(amountCents)` when claimable and org is GST-registered; else `gstCents = 0`. Client `AddExpenseScreen` L76 becomes a **labelled estimate only**.
- **Endpoints (tradie session auth, org-scoped):**
  - `GET /earnings/expenses` — list (paged)
  - `POST /earnings/expenses` — create (`Idempotency-Key` required)
  - `DELETE /earnings/expenses/:id` — soft-not-available; **hard delete** of org-owned row (table has no soft-delete column)
  - `GET /earnings/tax-report?period=quarter|…` — org-timezone windows; reuse **`InternalFacadeService.reports`** (or extract shared helper used by that method) so BAS numbers match Panel
- **Roles:** owner and manager may create/delete expenses and read the tax report; tradie role **read expenses / read tax** only (or blocked from tax — see open questions). Align with money sensitivity used on Panel.
- **Offline expenses:** same as invoice decision for Slice 1 — **block create while offline** with plain language (do not queue a no-op local write). Revisit when WatermelonDB is restored.
- **Contracts:** Zod schemas in `packages/contracts` (mobile/core export path, not Panel-only).
- **App:** wire `ExpensesScreen` / `AddExpenseScreen` / `TaxReportScreen` to these APIs; honest empty states; guide copy “not tax advice”.

#### Offline invoice — options compared (Slice 1)

| | **A1 — Real local persistence** | **A2 — Block offline create (recommended)** |
|---|---|---|
| Behaviour | Persist draft locally; queue `CREATE_INVOICE`; UI “Waiting to send”; never claim sent | If `!isConnected`, alert and stay on builder; no queue |
| Pros | Matches field use when coverage drops | Smallest; no false ledger; avoids RN 0.85 Watermelon no-op trap |
| Cons / risks | Needs working local DB; sync edge cases; larger Slice 1 | Offline job sites cannot invoice until online |
| Mitigation | Restore Watermelon first (separate effort) | Copy explains reconnect; online path unchanged |

**Recommendation:** **A2** for Slice 1. Persistence is a follow-up once offline storage works again (`invoiceRepository.ts` header).

#### Advantages (Option A overall)
- Stops lying money on launch-critical surfaces before building Features.
- Uses existing `expenses` + `earnings` + facade report math — no ADR-0015 §5 surface expansion.
- Aligns GST persist with ADR-0044.

#### Disadvantages / Trade-offs
- Fake QR/PayID/PayID-style flows disappear until a real product ADR.
- Offline invoicing waits for connectivity.
- Expense **category** and receipt OCR remain out of Slice 2.
- Quotes write path deferred (Slice 4).

#### Risks & mitigations
- **Risk:** Design catalog still deep-links to removed screens. **Mitigation:** update `DesignCatalogScreen` in the same Slice 1 PR.
- **Risk:** Panel and app tax diverge. **Mitigation:** share `InternalFacadeService.reports` / extracted helper; contract tests on BAS fields.
- **Risk:** Delete expense without soft-delete. **Mitigation:** confirm dialog; org-scoped delete only; audit row.

### Option B (Alternative): Put expenses under `payments`
- Same product, different prefix (`/payments/expenses`).
- **Reason for not choosing it:** Couples bookkeeping to card/cash settlement routes and confuses entitlement gates (`tapToPayEnabled`). Earnings already owns money-overview stats.

### Option C (Alternative): Slice 1 only ships “coming soon” everywhere including Expenses
- **Reason for not choosing it:** B8 names Expenses and Tax as launch priorities; Core already has table + BAS reads. Delaying Slice 2 keeps the paid tradie without a real BAS guide.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Unavailable / coming-soon / offline-blocked states use a single clear title + short message; `accessibilityRole="text"` / live region polite when status appears after a failed online action.
- Expense fields keep labels + hints (`Supplier`, `Date`, `Total, including GST`); estimate line labelled **“Estimated GST (guide only)”** — not “Saved”.
- Tax report: one screen title; period control labelled; BAS figures exposed as labelled values (not colour alone); disclaimer always visible.
- Destructive delete: confirm dialog with named action (“Delete expense …”), focus trap, Escape/back dismiss, return focus to trigger (match existing `ConfirmDialog` / native `Alert` patterns).

### 3.2. Keyboard & Navigation (where applicable)
- Native: focus order follows field order; no dead ends after removing PayOptions/CashPaid — PaymentScreen footer only exposes real actions.
- Confirm dialogs trap focus / restore focus per existing app patterns.

### 3.3. Visual, Cognitive & Motor
- Touch targets ≥ 44×44 (prefer 48) for Save / Delete / period chips / primary CTAs.
- Do not convey “unavailable” by greying alone — include text.
- Respect Reduce Motion: no celebratory motion on fake success (fake success removed).
- Contrast: use `@tradiemate/ui-native` tokens; warn only on real validation errors.

---

## 4. Verification Plan
- [ ] `tradie-mate-api`: `npm run type-check`, disposable-loopback DB tests for expense + tax routes (two-org isolation, GST rounding, idempotency, roles).
- [ ] `packages/contracts`: type-check / schema parse tests.
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint`, unit/UI tests for unavailable / coming-soon / offline block / expense list empty & filled / tax empty & BAS.
- [ ] Manual VoiceOver/TalkBack on Tax unavailable, Quotes coming soon, Add expense estimate label, delete confirm.
- [ ] Device checks listed in the spec (human).
- [ ] N/A Playwright web snapshot (no `tradie-mate-web` change).

---

## 5. Human Sign-off
- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Name / Handle>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** `<None / Details of requested changes>`
