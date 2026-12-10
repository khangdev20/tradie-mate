# ADR-0050: Wire the remaining launch screens in the app to real Core APIs

## Metadata
- **Date created:** 2026-12-10
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app` (screens, navigation, i18n, one native dependency for item 6) · `tradie-mate-api` (none planned) · `tradie-mate-web` (record only, §6)
- **Related spec:** `docs/specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md`
- **Related:** ADR-0015 (scope freeze, B3/B4/B8, §4), ADR-0047 (expenses + tax report, approved), ADR-0049 (app design parity), ADR-0003 (Marketplace removal), Auth step 1 hardening (`2026-11-30-auth-step-1-hardening.md`), `docs/TradieMate — Feature Guide and Product Specification.md` (Group C)

---

## 1. Context & Problem to Solve

Several app screens still say "coming soon" or have dead buttons although Core already serves the data. Other requested buttons would call endpoints that **do nothing** or are **deliberately disabled**. This ADR checks each of the nine requested items against ADR-0015 and the real API, and proposes which to build now, in what order, and which to leave out.

Rules that apply to every item:
- **No invented data.** Every amount, date and status shown comes from the API. Loading, empty, error and offline states are explicit; no placeholder numbers.
- **No new route group, table or provider** (ADR-0015 B2/B3). No API change is planned in this ADR.
- **Roles** come from the active session profile (`SessionProfile.role`: `owner | manager | tradie`). The UI hides actions a role cannot use, and still handles the API's `403` with plain text.
- The api client interceptor returns the body `{ success, data }`, so screens read `res.data.x`.

### Item summary

| # | Item | In ADR-0015 launch scope? | API ready? | Decision |
|---|------|---------------------------|------------|----------|
| 1 | Expenses (`GET/POST /earnings/expenses`, `DELETE /earnings/expenses/:id`) | **Yes — B8**, approved in ADR-0047 Slice 2 | **Yes** (owner/manager, idempotent create, soft delete) | **Build** |
| 2 | Tax report (`GET /earnings/tax-report`) | **Yes — B8**, ADR-0047 Slice 2 | **Yes** (owner only; `month/quarter/year`) | **Build** |
| 3 | Quotes | **Yes — B8** | **No.** Only Panel read routes (`/internal/orgs/:orgId/quotes*`); tables `quotes`, `quote_items`, `quote_events` exist; no create/send/accept path for the app | **Do not build here.** Keep "Quotes are coming soon". Minimal scope below for a separate ADR |
| 4 | Invoice "Mark paid" (`PATCH /invoices/:id/paid`) | Yes — core invoicing | **Yes** (`CASH` or `BANK_TRANSFER`; `409` if a card payment is pending or settled another way) | **Build** |
| 5 | Job "Approve completion" (`POST /jobs/:id/approve-completion`) | Team approval flow → frozen (B4) | **No — the endpoint is a no-op.** It only checks `status === 'COMPLETED'` and returns "approved"; nothing is stored, no role check | **Do not build** (would show a fake success) |
| 6 | Documents upload (`POST /documents/upload`) | Yes — restores an existing compliance screen | API yes; **production R2 storage is not configured** (upload returns `502 STORAGE_ERROR`); app has **no file picker** (removed earlier) | **Build, last among "build" items**; works end-to-end only after R2 is configured on Dokploy |
| 7 | Earnings payout history (`GET /earnings/payouts`) | Yes — extends the existing Earnings screen | **Yes** (owner only, last 50) | **Build** |
| 8 | Settings: link Google/Apple (`GET /auth/methods`, `POST /auth/link/:provider`, `DELETE /auth/unlink/:provider`) | No — Auth step 5 | **Disabled on purpose:** link/unlink return `410 AUTH_METHOD_CHANGE_UNAVAILABLE` (Auth step 1 hardening) | **Do not build** |
| 9 | Team (`/admin/group`, `/admin/jobs/assign`, `/admin/group/accept-invite`, `/enterprise/jobs`) | **No** — ADR-0015 B4 and §4 freeze Team features and Team UI; `enterprise` is "maintain existing behaviour" | Partly | **Do not build.** Existing Team screen (members list + SMS invite) stays as is |

Also note: **Customers** is a B8 priority that is not in this request. It stays the next B8 item after this ADR.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Build items 1, 2, 4, 7, 6 in that order; record 3, 5, 8, 9 as "not now"

Order: **Expenses → Tax report → Mark paid → Payout history → Documents upload.** One commit (or small group) per item, TDD, full app checks each time.

#### Item 1 — Expenses (`ExpensesScreen`, `AddExpenseScreen`)
- **List:** `GET /earnings/expenses?limit=25`, "Load more" with `nextCursor`. Row: supplier, date (`spentOn`), amount incl. GST, "GST $x" when `gstCents > 0`. Newest first as returned.
- **Add:** fields Supplier (required, ≤200), Date (default today, `DateTimeField` from ADR-0049), Amount incl. GST (required, > $0), **"GST can be claimed" switch — no default, must be chosen** (ADR-0047 condition 4), helper "Estimated GST (guide only): $x" shown only after the switch is on. Body `{ supplier, spentOn, amountCents, gstClaimable }`. Core computes `gstCents`; the app never sends GST.
- **Idempotency:** one `Idempotency-Key` per form submission, reused if the same submission is retried after a network error; a new key after a successful save.
- **Delete:** row action "Delete" → confirm dialog naming supplier and amount ("Delete expense from Bunnings, $45.00? It will be removed from your tax report.") → `DELETE /earnings/expenses/:id` (soft delete). Remove from list only after success.
- **Roles:** owner and manager see list + add + delete. `tradie` sees "Only the business owner or a manager can record expenses." (no list call).
- **States:** loading spinner; empty "No expenses yet" + "Add expense" button; error text + "Try again"; **offline: Add is blocked** with "You're offline. Connect to save this expense." (ADR-0047 interim A2 — no queue); offline list shows the last error state, not cached amounts.
- **Tests:** list renders API rows; empty state; tradie role sees no list call; add posts exact body + `Idempotency-Key`, refuses submit until the GST switch is chosen; retry reuses the key; offline blocks without calling the API; delete calls DELETE only after confirm and removes the row; API `403` shows plain text.

#### Item 2 — Tax report (`TaxReportScreen`)
- **Placement (choice):** keep the existing `TaxReport` route in the Profile stack and open it from a "Tax report" row on the **Expenses** screen (owner only). Reason: the report is "GST collected − GST on expenses", so it sits with the bookkeeping, and Earnings is about money received. Alternative (entry from Earnings) is in Option B.
- **Content:** period segmented control Month / Quarter / Year (default Quarter); `from–to` dates as a subtitle; rows Sales incl. GST, GST collected, GST on expenses, **GST to pay (BAS estimate)**; the `exclusions` strings as a bullet list; disclaimer "Guide only, not tax advice."
- **Roles:** owner only. The entry row is hidden for manager/tradie; a `403` shows "Only the business owner can see the tax report."
- **States:** `empty: true` or `bas: null` → "No paid invoices or expenses in this period"; loading; error + retry; offline "Connect to see your tax report" (no cached figures).
- **Tests:** renders the four figures from the API for the chosen period; switching period re-requests with `?period=`; empty and `bas: null`; manager sees no entry row; `403` text; offline makes no call.

#### Item 4 — Mark paid (`InvoiceDetailScreen`)
- Shown when the invoice is unpaid (`status` not `PAID`/`VOID`), next to the existing payment action. Label "Mark as paid".
- Tap → `ActionSheet` (ADR-0049) "How was it paid?" — **Cash** / **Bank transfer** / Cancel → confirm dialog "Mark INV-0002 ($550.00) as paid by bank transfer? You can't undo this in the app." → `PATCH /invoices/:id/paid { paymentMethod }`.
- On success: status updates to Paid from the response; `alreadyPaid: true` shows "This invoice was already paid." `409 PAYMENT_IN_PROGRESS` / `PAYMENT_ALREADY_SETTLED` show the API message. Offline: button disabled with "Connect to record a payment".
- Card payments are untouched (still Stripe Terminal / payment link).
- **Tests:** button hidden for PAID/VOID; cancel at either step makes no call; confirm sends the chosen method; success updates status; `409` message shown; offline disabled.

#### Item 7 — Payout history (`EarningsScreen`)
- New "Payouts" section under the existing stats, owner only: `GET /earnings/payouts`. Row: amount, status label (Pending / Processing / Paid / Failed — text, not colour only), created date, "Arrives {expectedArrivalAt}" or "Paid {paidAt}".
- Hidden for manager/tradie (API is owner-only). Empty "No payouts yet". Error inline with retry; it does not block the rest of Earnings.
- **Tests:** rows from API; owner-only call; empty; failed status shown as text.

#### Item 6 — Documents upload (`DocumentsScreen`)
- Add `@react-native-documents/picker` (the replacement named in the current code comment; requires `pod install`). Pick one JPEG/PNG/WEBP/PDF ≤ 20 MB, send `multipart/form-data` `{ file, documentType }` to `POST /documents/upload`, then reload the list.
- **Why `/upload` and not presign + complete:** one request, matches the request and the existing API tests; presign also needs R2 and adds a direct device→R2 PUT. Trade-off: the file passes through the API (20 MB cap already enforced).
- Replace the stray Vietnamese test alert ("Tạm tắt…") with real behaviour. Error texts map `413` (too large), `415` (wrong type), `502 STORAGE_ERROR` ("Upload isn't available right now. Try again later."). Offline: Upload disabled with "Connect to upload".
- **Blocked in production until R2 is configured** (`R2_*` on Dokploy). Until then the 502 message is what users see — honest, but the feature is not usable.
- **Tests:** picker cancel makes no call; picked file posts FormData with `documentType`; 413/415/502 texts; list reloads after success.

#### Items not built now
- **3 Quotes — minimal scope for a separate ADR:** (a) app routes to create/list/get a quote with line items (needs a decision on route group: B3 says no new group, so either `invoices` or `jobs`, or explicit scope approval for `quotes`); (b) send by SMS/email with a **hashed customer link token** (launch sequence 2b / Auth step 6); (c) customer accept/decline page on the web; (d) accept → create/confirm job (Feature Guide C). None of (a)–(d) exists for the app today. Until then `QuoteScreen` keeps "Quotes are coming soon".
- **5 Approve completion:** the endpoint stores nothing, so a button would claim an approval that never happened. If wanted later: an API change (who may approve, store `approvedAt/approvedBy`, an audit row) under a Team ADR — Team is frozen at launch (B4).
- **8 Link Google/Apple:** link/unlink are intentionally `410` until proof-based linking (Auth step 5). No app UI; sign-in with existing methods is unchanged.
- **9 Team:** frozen (B4, §4). `/enterprise/jobs` is outside the core launch set.

- **Advantages:** removes "coming soon" from the two B8 items whose API is done; every new figure is real; no API or schema change; small, testable commits.
- **Disadvantages / Trade-offs:** Quotes (the first B8 priority) remains unavailable; documents upload ships before production storage is ready; one new native dependency.
- **Risks & mitigations:** wrong role gating → API remains the source of truth (`403` handled); duplicate expenses on flaky networks → idempotency key reuse; mistaken "Mark paid" → two-step choice + named confirm; picker native build issues → Release build on the iPhone 17 simulator before reporting done.

### Option B (Alternative considered): Tax report opened from Earnings
- Earnings already shows money in, so the report would be one tap from there. **Not chosen:** it splits bookkeeping across two screens, and the report depends mostly on expenses. Can be added later as a second entry with no other change.

### Option C (Alternative considered): Build all nine items as asked
- **Not chosen:** items 5 and 8 would show success for actions that do not happen (no-op / `410`), item 3 has no API, and item 9 is frozen by ADR-0015.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- All new controls are `@tradiemate/ui-native` `Button` / `Pressable` with `accessibilityRole="button"` and a label that names the object: "Delete expense from Bunnings, $45.00", "Mark INV-0002 as paid", "Upload trade licence".
- The GST switch uses `accessibilityRole="switch"` with label "GST can be claimed" and `accessibilityState={{ checked }}`; before a choice is made the hint says "Required".
- Money is read in words-friendly form (`$45.00`, not "4500"). Tax report rows pair each label and value in one accessible element ("GST to pay, BAS estimate, $1,230.00").
- Period control: `accessibilityRole="tab"` items with `accessibilityState={{ selected }}`.
- Errors after an action (save failed, upload failed, 409) are announced with `AccessibilityInfo.announceForAccessibility`; empty/offline states are plain text, not colour.
- Section titles use `accessibilityRole="header"` (Expenses, Payouts, Tax report).

### 3.2. Keyboard & Navigation
- Add expense form: logical focus order Supplier → Date → Amount → GST switch → Save; `returnKeyType="next"` between text fields; amount uses a decimal keypad.
- Dialogs/ActionSheets close with Cancel and return focus to the triggering button; no dead ends — every screen keeps the back button.
- External keyboard (iPad): all actions reachable as buttons; no custom shortcuts.

### 3.3. Visual, Cognitive & Motor
- Touch targets ≥ 44×44 pt (row actions and the period control 48 pt for gloved use).
- Contrast uses ui-native tokens (WCAG AA). Status (Paid / Failed / Pending, payout and invoice) is always text plus tone, never colour only.
- Destructive or money actions use two steps (choose → confirm) with the amount and invoice number in the confirm text.
- Plain wording; "Guide only, not tax advice" on the tax report and the GST estimate.
- No new animation beyond the existing ActionSheet, which already respects Reduce Motion (ADR-0049).

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand` after each item (27 suites, 256 tests passing).
- [x] `tradie-mate-api`: `npm run type-check`, `npm test` (no API change; 41 passed, 13 DB-gated integration suites skipped, 210 tests passing).
- [x] `packages/ui-native`: N/A (no shared component changed).
- [x] Release build on the iPhone 17 simulator; Maestro read-only flow signed in with the Neon test account and captured Expenses, Add expense (form only — no save), Tax report, Invoice detail (Mark paid sheet opened on `INV-0006` then cancelled), Earnings payouts, Documents. **No real writes** on shared data.
- [x] N/A Playwright (no web change in this ADR).
- [ ] VoiceOver and Android: not verified in this round (tracked).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Date approved:** `2026-12-10`
- **Notes / Attached conditions:** Approved as written. Build order: Expenses → Tax report → Mark paid → payout history → documents upload; one commit (or small group) per item. Items 3, 5, 8 and 9 stay out.

---

## 6. Record: web clean-up done as a hotfix (2026-12-10)

Not part of the approval above; recorded because it removed a whole screen.
- Removed the `/marketplace` page (`MarketplacePage`) and the "Find a tradie" links in the landing header/footer. The API no longer registers the marketplace router, so every call returned 404. This carries out ADR-0003 as reaffirmed by ADR-0015 §4 ("keep route and navigation entry points out of live flows"). `/book`'s back link now goes to `/`.
- Enterprise portal: removed the per-job "Dispatch" button. It called `POST /enterprise/jobs/:id/dispatch`, which does not exist; the real `POST /enterprise/jobs/dispatch` creates a dispatch from property details and a tradie id. The queue stays read-only (ADR-0015: enterprise is "maintain existing behaviour"), and its timestamp is labelled "Dispatched" because it is `dispatchedAt`.
