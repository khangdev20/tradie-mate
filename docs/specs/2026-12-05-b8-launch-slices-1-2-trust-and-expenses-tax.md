# Spec: B8 launch Slices 1–2 — trust fixes, expenses, tax report

Status: **APPROVED** (see [ADR-0047](../decisions/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md))  
Date: 2026-12-05  
Approver: Khang Vo  
Scope: `tradie-mate-app`, `tradie-mate-api` (`earnings` routes), `packages/contracts`  
Out of scope: Quotes write/send (Slice 4), Xero, receipt OCR / Textract, Stripe Connect onboarding, new route groups / tables / providers (ADR-0015). **Allowed:** additive `expenses.deleted_at` column.

Delivery: **Slice 1 first** → verify app → **STOP** until human “continue” → Slice 2.

---

## 1. Goals

1. **Slice 1 — Trust:** No inventing-money screens; offline invoice create blocked (interim); Quotes / Tax honest.
2. **Slice 2 — Expenses + Tax:** Soft-delete expense CRUD; Core GST; owner-only tax report.

---

## 2. Slice 1 — Trust fixes (mobile)

### 2.1 Entry points after change

| Entry today | After Slice 1 |
|---|---|
| `PaymentScreen` → “Other ways to pay” → `PayOptionsScreen` | Remove. Keep Tap to Pay + **Record cash payment**. |
| `PayOptionsScreen` / `CashPaidScreen` | Unregistered; **delete files** if nothing imports them. |
| `Backlog` | Unregistered; delete file if unused. Catalog “Money owed” → Invoices list. |
| Profile → Tax report | “Tax report is not available yet” — no numbers, no Xero/Share. |
| Quote | “Quotes are coming soon.” |

### 2.2 Offline invoice (interim A2)

If `!isConnected` on Generate Invoice: alert — connect to create an invoice; **nothing saved**; do **not** call `saveOfflineInvoice` / `addToQueue('CREATE_INVOICE')`.

**Tracked gap:** restore local persistence (“Waiting to send”) when offline DB works again (ADR-0047).

### 2.3 Acceptance — Slice 1

- [ ] No navigator routes to CashPaid, PayOptions, Backlog.
- [ ] PaymentScreen has no path to fake QR/PayID.
- [ ] TaxReportScreen: no invented numbers; no Xero/Share.
- [ ] QuoteScreen: no “sent” / “draft saved” success.
- [ ] Offline Generate Invoice does not enqueue `CREATE_INVOICE`.
- [ ] Orphan screen files deleted only when grep-clean.

### 2.4 Files likely touched — Slice 1

Navigators, `types.ts`, `PaymentScreen`, `InvoiceScreen`, `QuoteScreen`, `TaxReportScreen`, `DesignCatalogScreen`, tests; delete CashPaid / PayOptions / Backlog if unused.

---

## 3. Slice 2 — Expenses and tax (after “continue”)

### 3.1 Routes (`earnings`)

| Method | Path | Roles |
|---|---|---|
| `GET` | `/earnings/expenses` | owner, manager (tradie: no or read-only per ADR — **list allowed for manager/owner**; tradie **no**) |
| `POST` | `/earnings/expenses` | owner, manager |
| `DELETE` | `/earnings/expenses/:id` | owner, manager — sets `deleted_at`, audit snapshot |
| `GET` | `/earnings/tax-report` | **owner only** (manager/tradie → **403**) |

Tradie: **no** create/delete/tax. Manager: create/list expenses; **never** tax totals.

### 3.2 Migration

Next free Core migration (e.g. `0015_…`): `ALTER TABLE expenses ADD COLUMN deleted_at timestamptz NULL`. Never edit prior SQL. Lists and BAS (`InternalFacadeService` / shared helper) use `deleted_at IS NULL`.

### 3.3 Create body

- Client: `supplier`, `spentOn`, `amountCents`, **`gstClaimable` (required boolean, explicit toggle)**, optional `jobId`.
- Core ignores any client `gstCents`. Stores `GSTService.calculateFromTotal` when claimable && org GST-registered; else `0`.
- UI: labelled toggle + **“Estimated GST (guide only)”**.
- `Idempotency-Key` on create; org-scoped.

### 3.4 Offline expense

Block create while offline (same interim as invoice). Tracked gap for later persistence.

### 3.5 Tax report

Reuse shared BAS logic with Panel reports; org timezone; quarter default; empty honest state; “guide only, not tax advice.”

### 3.6 Acceptance — Slice 2

- [ ] Soft delete + BAS excludes deleted; audit has full snapshot.
- [ ] Manager 403 on tax-report; can create/list expenses.
- [ ] Owner sees BAS; tradie denied write/tax.
- [ ] Idempotency + two-org isolation + GST rounding tests on disposable loopback DB.
- [ ] No hard delete; no new route group/table/provider.

---

## 4. Test plan

- Slice 1: app type-check, lint, tests.
- Slice 2: contracts; Core unit/integration on **127.0.0.1 disposable DB only** (never Neon); app expense/tax screens.

### Device checks (human)

1. Airplane mode → Generate Invoice → blocked message, no false queue claim.
2. Tax report → unavailable (Slice 1) / owner BAS (Slice 2).
3. Quotes → coming soon.
4. Collect payment → no Other ways to pay / fake QR/PayID.

---

## 5. Out of scope

Quotes write path, Xero, OCR, Stripe Connect onboarding, hard delete, category column, Watermelon restore (tracked gap only).

---

## 6. Open questions (resolved at approval)

| # | Resolution |
|---|---|
| Q1 Offline cash queue | Keep in Slice 1 |
| Q2 Category | Not persisted |
| Q3 Roles | As ADR sign-off (owner-only tax; manager expenses; no tradie write/tax) |
| Q4 Delete | Soft `deleted_at` |
| Q5 Periods | Quarter default; month/year if shared reports support |
| Q6 BAS helper | Extract shared with facade |
| Q7 Orphan files | Delete if grep-clean |

---

## 7. Delivery order

| Order | Work | Size |
|---|---|---|
| 1 | Slice 1 trust + verify app + **STOP** | S |
| 2 | Contracts + `deleted_at` migration | S |
| 3 | Expense CRUD + tax-report + tests | M |
| 4 | App Expenses / Tax wiring | M |
