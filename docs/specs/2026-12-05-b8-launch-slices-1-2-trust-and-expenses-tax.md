# Spec: B8 launch Slices 1–2 — trust fixes, expenses, tax report

Status: **PENDING_HUMAN_APPROVAL** (see [ADR-0045](../decisions/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md))  
Date: 2026-12-05  
Scope: `tradie-mate-app`, `tradie-mate-api` (`earnings` routes), `packages/contracts`  
Out of scope: Quotes write/send (Slice 4), Xero, receipt OCR / Textract, Stripe Connect onboarding, new tables / route groups / providers (ADR-0015)

---

## 1. Goals

1. **Slice 1 — Trust:** No mobile screen that invents money or claims save/send/export success without a real API. Offline invoice create does not enqueue a no-op. Quotes and Tax (until Slice 2) are honest about unavailability.
2. **Slice 2 — Expenses + Tax:** Create/list/delete expenses on the existing `expenses` table; Core computes `gstCents`; app Tax report reads Core BAS via a tradie-auth route that reuses Panel report logic.

---

## 2. Slice 1 — Trust fixes (mobile)

### 2.1 Entry points after change

| Entry today | After Slice 1 |
|---|---|
| `PaymentScreen` → “Other ways to pay” → `PayOptionsScreen` | Remove that navigation. PaymentScreen keeps Tap to Pay (when entitled + online) and **Record cash** → `POST /payments/record-cash` only. |
| `PayOptionsScreen` → `CashPaidScreen` | Both screens **unregistered** from `InvoicesNavigator` and `JobsNavigator`. Files may remain unused until a later cleanup commit in the same slice. |
| `JobsNavigator` → `Backlog` | Route **removed**. No in-app “Money owed” mock. |
| `DesignCatalogScreen` rows for Money owed / PayOptions / Cash paid / New quote | Point Money owed → Invoices tab list; Collect cash → document-only or Payment flow with a real `invoiceId` if catalog can supply one, otherwise remove the row; New quote → Quotes coming-soon screen or remove. |
| Profile → Tax report | Still opens `TaxReportScreen`, which shows **unavailable** (no numbers). |
| Invoices → Quote (catalog) | `QuoteScreen` shows **Quotes are coming soon** only. |

### 2.2 TaxReportScreen (interim)

- Remove hardcoded `YEAR` object and all numeric KeyValues / HeroValue amounts.
- Remove Share and “Send to Xero” actions and preview banners.
- Show: title “Tax report”; body **“Tax report is not available yet.”**; short secondary line that it will use your paid invoices and expenses when ready; no dollar amounts.
- Accessibility: status text available to VoiceOver; no live region spam on mount.

### 2.3 QuoteScreen (until Slice 4)

- No mock customer/items editor that can “Save draft” / “Send quote” with success banners.
- Single honest state: **“Quotes are coming soon.”** Optional one-line: you can still invoice from a job today.
- No localStorage; no invented totals.

### 2.4 Offline invoice (recommended: block)

**Compare (see ADR):**

| Approach | Summary | Risk |
|---|---|---|
| Persist locally + “Waiting to send” | Fix Watermelon no-op; survive restart | Large; RN 0.85 offline DB still disabled |
| **Block offline create** | If offline on Generate Invoice: alert, do not queue | Cannot invoice without network |

**Chosen for Slice 1:** block. Change `InvoiceScreen` offline branch: do not call `saveOfflineInvoice` / `addToQueue('CREATE_INVOICE')`. Message example: “Connect to the internet to create an invoice. Nothing was saved.”

Cash offline queue on `PaymentScreen` (`RECORD_CASH_PAYMENT`) is unchanged in Slice 1 (already hits a real sync action when online sync runs) — **open question** if it should also be blocked for consistency.

### 2.5 Acceptance criteria — Slice 1

- [ ] No navigator route to `CashPaid`, `PayOptions`, or `Backlog`.
- [ ] PaymentScreen has no path to fake QR/PayID UI.
- [ ] TaxReportScreen shows zero invented numbers and no Xero/Share success.
- [ ] QuoteScreen cannot display “Quote sent” / “Draft saved” success.
- [ ] Offline Generate Invoice does not enqueue `CREATE_INVOICE` and does not claim success.
- [ ] Online invoice create + PaymentScreen cash/card paths still compile and existing payment unit tests pass.
- [ ] Design catalog does not deep-link into removed money mocks.

### 2.6 Files likely touched — Slice 1

- `tradie-mate-app/src/screens/invoices/InvoicesNavigator.tsx`
- `tradie-mate-app/src/screens/jobs/JobsNavigator.tsx`
- `tradie-mate-app/src/app/navigation/types.ts`
- `tradie-mate-app/src/screens/invoices/PaymentScreen.tsx`
- `tradie-mate-app/src/screens/invoices/InvoiceScreen.tsx`
- `tradie-mate-app/src/screens/invoices/QuoteScreen.tsx`
- `tradie-mate-app/src/screens/expenses/TaxReportScreen.tsx`
- `tradie-mate-app/src/screens/dev/DesignCatalogScreen.tsx`
- Tests under `tradie-mate-app/__tests__/…` as needed
- Optionally leave `CashPaidScreen.tsx` / `PayOptionsScreen.tsx` / `BacklogScreen.tsx` in tree but unused (prefer unregister first; delete only if lint forbids orphans)

---

## 3. Slice 2 — Expenses and tax report (Core + app)

### 3.1 Route group: `earnings`

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/earnings/expenses` | List org expenses (newest `spentOn` first); cursor or limit/offset consistent with nearby list routes |
| `POST` | `/earnings/expenses` | Create; **requires** `Idempotency-Key` |
| `DELETE` | `/earnings/expenses/:id` | Delete org-owned row |
| `GET` | `/earnings/tax-report` | Tax / BAS summary for the app |

Also available under `/api/v1/earnings/…` if that dual prefix pattern remains for this group (`app.ts` today registers both).

**Why `earnings`:** already owns money overview (`/stats`, payouts). Expenses and BAS are bookkeeping, not card capture (`payments`).

### 3.2 Existing table only

`expenses` (`tradie-mate-api/src/db/schema/org-payments.ts`):

- Write: `orgId`, `supplier`, `amountCents` (total **including** GST), `gstCents` (Core), `currency` default `AUD`, `spentOn`, optional `jobId`, optional `receiptFile` (null in Slice 2 — no OCR).
- **No** category column — UI category chips are not persisted in Slice 2 (open question if a later column is approved under B5).

### 3.3 Create body (contracts)

Client sends approximately:

```ts
{
  supplier: string,          // trimmed, required
  spentOn: string,           // YYYY-MM-DD in org calendar sense
  amountCents: number,       // int > 0, GST-inclusive total
  gstClaimable?: boolean,    // default true if org gstRegistered; if false → gstCents 0
  jobId?: string | null      // uuid, org-owned job or omit
}
```

Core:

1. Resolve tenant `orgId` / profile; reject cross-org `jobId`.
2. Read `organisations.gstRegistered`.
3. If `gstClaimable === false` or not GST-registered → `gstCents = 0`.
4. Else `gstCents = GSTService.calculateFromTotal(amountCents).gst` (integer cents; domain SSoT).
5. Enforce DB check `gstCents between 0 and amountCents`.
6. Idempotency: scope `expense.create:${orgId}`, same pattern as invoice create (hash body; replay identical response; 409 on key reuse with different body).
7. Audit: write org audit entry on create/delete when the existing audit helper is available for tradie routes; if only internal audit exists, record the minimum already used by similar money writes — **do not** add a new audit table.

### 3.4 List / delete

- List: org filter only; never leak other orgs (two-org test).
- Delete: 404 if wrong org or missing; confirm on client.

### 3.5 Tax report route

- `GET /earnings/tax-report?period=quarter` (also support `month` / `year` if facade already does — default **current BAS quarter to date** in **org timezone**).
- Implementation: call shared logic with `InternalFacadeService.reports` (extract private helpers if needed so Panel and app cannot drift). Prefer returning the existing `bas` object shape from `reportsSummarySchema` plus a small app-facing envelope:

```ts
{
  period: string,
  from: string,
  to: string,
  bas: {
    from, to,
    salesInclGstCents,
    gstCollectedCents,
    gstOnExpensesCents,
    basGstToPayCents
  } | null,  // null when org not GST-registered
  exclusions: string[],
  empty: boolean  // true when no paid invoices and no expenses in scope — drives honest empty UI
}
```

- Copy on app: **“Guide only — not tax advice. Check with your accountant.”**
- Empty: no invented FY profit; explain that paid invoices and expenses will appear here.

### 3.6 App wiring

- `ExpensesScreen`: load list; hero = sum for current month from API or omit hero until data exists (no mock `$851`); row opens detail or delete; FAB → AddExpense.
- `AddExpenseScreen`: real save; estimate GST labelled; on success navigate back and refresh; never “Expense saved in preview”.
- `TaxReportScreen`: replace unavailable state with live BAS when Slice 2 ships; period control; empty state when `empty`.
- Offline create expense: **block** (same as invoice Slice 1 recommendation).

### 3.7 Roles

| Action | owner | manager | tradie |
|---|---|---|---|
| List expenses | yes | yes | yes |
| Create / delete expense | yes | yes | **no** (recommended) |
| Tax report | yes | yes (read) | **no** (recommended) |

Open question if Solo should allow the single tradie profile the same as owner.

### 3.8 Acceptance criteria — Slice 2

- [ ] Creating an expense stores Core-computed `gstCents`; client estimate is not written.
- [ ] Duplicate `Idempotency-Key` + same body returns the same expense; different body → 409.
- [ ] Org A cannot read/delete Org B expenses.
- [ ] Tax report BAS matches Panel reports for the same org/fixtures (shared helper).
- [ ] GST registered false → `bas` null; claimable false → `gstCents` 0.
- [ ] Rounding: known cent fixtures match `packages/domain` `calculateFromTotal`.
- [ ] App shows empty expenses / empty tax without fake dollars.
- [ ] No new drizzle table; no new route directory under `src/routes`.

### 3.9 Files likely touched — Slice 2

- `tradie-mate-api/src/routes/earnings/index.ts` (+ service module if extracted)
- `tradie-mate-api/src/services/internal-facade.service.ts` (shared extract only)
- `tradie-mate-api/src/services/gst.service.ts` (use existing)
- `tradie-mate-api/tests/integration/…` and/or `tests/unit/…` for expenses/tax
- `packages/contracts/src/…` (core/mobile schemas + exports)
- `tradie-mate-app/src/screens/expenses/*.tsx`
- `tradie-mate-app/src/services/apiService` usage / thin API helpers
- App tests for expense/tax screens

---

## 4. Test plan

### 4.1 Automated

| Area | Plan |
|---|---|
| Contracts | Parse create/list/tax schemas; reject non-int cents |
| Core unit | GST from total; claimable false; not registered |
| Core integration | **Disposable loopback Postgres only** (`NODE_ENV=test`, `127.0.0.1`); never Neon. Two orgs; idempotency; role denials; delete 404 cross-org |
| App | Slice 1 state screens; offline invoice blocked; Slice 2 list/empty/error/retry; tax empty vs BAS |

### 4.2 Device checks (human)

1. Online: create invoice → PaymentScreen record cash → (after Slice 2) expense → tax report updates.
2. Airplane mode: Generate Invoice shows block message; no queue growth for `CREATE_INVOICE`.
3. VoiceOver: Tax unavailable / Quotes coming soon / GST estimate label.
4. Confirm delete expense; after delete, tax GST-on-purchases decreases.
5. **Not required in these slices:** Stripe Terminal, Connect onboarding, Xero, OCR.

---

## 5. Accessibility notes (summary)

- Honest empty / coming-soon / offline-blocked copy as primary content, not icons alone.
- 44×44 pt minimum targets on Save, Delete, period controls, FAB.
- Estimate GST never announced as “saved”.
- Reduce motion: no success confetti on removed preview banners.

---

## 6. Explicitly out of scope

- Quotes create/send/accept and quote→invoice (Slice 4).
- Xero export / “Send to Xero”.
- Receipt scan OCR (Textract) and `receiptFile` upload UX.
- Stripe Connect account onboarding / Tap to Pay entitlement product work beyond leaving PaymentScreen as-is.
- Soft-delete column, expense category column, multi-currency.
- Panel UI changes (Panel reports already wired; share helper only).
- Restoring WatermelonDB offline invoice persistence.

---

## 7. Open questions (with recommendations)

| # | Question | Recommendation |
|---|---|---|
| Q1 | Offline `RECORD_CASH_PAYMENT` queue — keep or block in Slice 1? | **Keep** for Slice 1 (sync path exists). Revisit with offline invoice persistence later. |
| Q2 | Persist expense **category** without a DB column? | **Do not** invent storage. Chips UI-only or remove from save payload until a B5 column ADR. |
| Q3 | May `tradie` role create expenses / open tax report? | **No** create/delete/tax for `tradie`; owner+manager only. Solo owners use owner role. |
| Q4 | Hard delete vs forbid delete? | **Hard delete** with confirm — table has no soft-delete. |
| Q5 | Tax `period` query: quarter only vs month/year? | Support **quarter (default)**, plus month/year if shared `reports` already does — same windows as Panel. |
| Q6 | Extract report helper vs call `InternalFacadeService.reports` from earnings? | **Extract shared function** used by facade + earnings to avoid a circular dependency and keep one BAS definition. |
| Q7 | Delete unused mock screen files in Slice 1 or only unregister? | **Unregister + update catalog** in Slice 1; delete files in the same slice if nothing imports them (keeps tree honest). |

---

## 8. Delivery order and sizes

| Order | Work | Size | Depends on |
|---|---|---|---|
| 1 | Slice 1 navigators + PaymentScreen + Tax unavailable + Quote coming soon + offline invoice block + catalog | **S** | Approval |
| 2 | Contracts for expense + tax-report | **S** | Approval |
| 3 | Core earnings expense CRUD + idempotency + tests (loopback) | **M** | 2 |
| 4 | Shared BAS helper + `GET /earnings/tax-report` + tests | **M** | 3 (expenses feed BAS) |
| 5 | App Expenses / AddExpense / TaxReport wiring + tests | **M** | 3–4 |

**Suggested ship:** merge Slice 1 as soon as green (trust). Slice 2 as a second PR behind the same ADR approval.

---

## 9. ADR-0015 freeze check

| Ask | Answer |
|---|---|
| New route group? | **No** — `earnings` only |
| New logical table? | **No** — `expenses` exists |
| New provider? | **No** |
| Stop condition | If implementation discovers a required new table/group/provider, **stop and ask** before coding |
