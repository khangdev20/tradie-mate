# ADR-0049: App design parity fixes (small and medium items)

## Metadata
- **Date created:** 2026-12-09
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app` (one new local dependency, one new screen). `packages/ui-native` only if the sign-in hero or action sheet needs a shared piece. No API, database or auth change.
- **Related spec:** Design boards in `docs/design/` (`Main`, `JobDetail`, `NewJob`, `SignIn`, `Settings`, `Jobs`, `Invoices`)
- **Related decisions:** [ADR-0020](2026-12-01-mobile-sign-in-flow-completion.md) (one Sign in screen, kept), [ADR-0031](2026-12-01-app-screen-completion-mock.md) (mock screens), [ADR-0032](2026-12-01-mobile-tab-bar-design-parity.md) (tab bar), [ADR-0038](2026-12-02-ui-native-phase-4-screen-migration.md) (this ADR replaces its "keep the four Today buttons" choice)

---

## 1. Context & Problem to Solve

A screen-by-screen comparison of the running app with the design boards (2026-12-09) found the gaps below. Clear runtime bugs from the same review were fixed separately as hotfixes (response bodies read twice, missing back buttons, a stuck tab root, raw status enums, sample invoice lines). What remains changes layout or flow, so it needs approval.

1. **Settings shows invented facts:** "CommBank · ending 4821" and Xero "Connected". The switches there (Tap to Pay, GST, notifications, dark mode) change nothing.
2. **Today:** four floating buttons cover the job list. "Scan Invoice" opens Documents. "Offline Mode" repeats the Online chip.
3. **Invoices:** tapping a row does nothing for most invoices, and navigates to a route that does not exist for invoices with a job.
4. **New job / Quick job:** the date and time is typed as an ISO string.
5. **Navigation:** the tab bar stays on every sub screen, re-tapping a tab does not return to its root, and sub screens use several header styles.
6. **Job detail:** layout differs from the board, the main action can be below the fold, and "Add Photo" does nothing.
7. **Sign in:** the board gained a new header (2026-12-03) that the app does not have.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): fix in the app, no API change

**A1. Settings: show only what is true.**
- Remove the sample payout account text; the row stays and still opens payout setup.
- Xero row reads `GET /integrations/xero/status` (already used by Integrations) and opens Integrations.
- Hide the switches that do nothing and the "Syncs on Wi-Fi only" line. "Offline sync" opens Sync Health.
- Trade-off: Settings becomes short and differs from the board until those settings exist. A GST switch that looks on or off while invoices ignore it is the bigger risk.

**A2. Today: one "+" button, as on `Main`.**
- A 56 pt "+" at the bottom right opens a bottom sheet with "Quick job" and "New job".
- Remove "Scan Invoice" and "Offline Mode"; Documents stays under Profile, Sync Health stays on the Online chip.
- The list gets bottom padding so the button never hides the last row.
- Trade-off: creating a job takes two taps instead of one.

**A3. Invoices: a read-only invoice detail screen.**
- New `InvoiceDetail` screen using the row data already loaded: number, status, subtotal, GST, total, created / due / paid dates.
- "View PDF" uses `GET /invoices/:id/pdf`. Unpaid invoices (Draft, Sent, Overdue) get "Take payment", which opens the existing `Payment` screen.
- Trade-off: no line items on screen (they are in the PDF), because there is no `GET /invoices/:id`.
- Risk: the PDF endpoint has not been exercised from the app. If it fails, show the error and keep the rest of the screen.

**A4. Date and time picker.**
- Add `@react-native-community/datetimepicker` (local library; not a new provider under ADR-0015 §2.3).
- Replace the text field with a "When" row showing for example "Today, 8:00 AM"; tapping it opens the system picker. Default is the next full half hour. The API still receives ISO 8601.
- Trade-off: native dependency, so iOS needs `pod install` and a new build.

**A5. Navigation.**
- Show the tab bar on the four tab roots only (Today, Jobs, Invoices, Profile).
- The custom tab bar emits `tabPress`, so re-tapping a tab returns to its root.
- Move the remaining pushed screens (Language, Sync Health, Quick job, Signature) to `NavHeader`.
- Risk: without the tab bar, each sub screen must keep content clear of the home indicator. Check every pushed screen on a device.

**A6. Job detail, following `JobDetail`.**
- Title "Job". Status with date and time, job title, address, customer at the top; then Call / Message, map, notes, photos.
- The slide action (or "Generate Invoice" when completed) is pinned to the bottom.
- Hide "Add Photo" until photo upload exists; existing photos still show.
- Left out on purpose: "Create quote" (Quote is still a mock screen).
- Correction found during implementation: jobs do store `estimatedDurationMin`, so the duration is shown beside the time as on the board.

**A7. Sign in: header only.**
- Add the board's green header (logo, "Quote it. Do it. Get paid.", receipt) and its button style.
- Keep ADR-0020's single screen with email and password together. The board `SignInEmail` shows a two-step email flow; it is not adopted here, because two steps work worse with password managers.
- The header collapses when the keyboard is open.

### Option B (Alternative considered): add API support first
`GET /invoices/:id` with line items, stored settings, and a payout account endpoint.
- **Reason for not choosing it now:** it changes the API contract and database, which is not a small or medium item. It can follow without redoing the screens above.

### Not in this ADR
Large items (Profile tab as Account with real data, Invoices list and builder per board, Documents and Earnings), New job with quoting, cash / other payment options, dark mode.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- "+" button: role `button`, label "Create job", `accessibilityState.expanded` while the sheet is open. Sheet options are buttons with full names; the sheet title is a header.
- "When" row: one button whose label includes the value ("When, today 8:00 AM"), hint "Opens date and time picker".
- Invoice detail: amounts are read with their labels ("GST, 20 dollars 50"); status is text.
- Every pushed screen exposes the title as a header and a "Back" button.
- Sign-in header art is decorative (`accessibilityElementsHidden`); only the headline is read.

### 3.2. Keyboard & Navigation
- Bottom sheet is modal for screen readers (`accessibilityViewIsModal`), closes on backdrop, "Cancel", swipe down and Android back, and returns focus to "+".
- Focus order follows reading order; the pinned job action comes last.

### 3.3. Visual, Cognitive & Motor
- Targets at least 44x44 pt; the "+" button 56 pt, the slide action and primary buttons at least 48 pt (gloved use).
- White text on the sign-in header green and all status colours must meet 4.5:1.
- Status is never colour alone.
- Reduce Motion: sheet and header collapse change without animation.
- Slide to act keeps a non-drag alternative for screen reader and switch users (check the current `SlideAction` and add one if missing).

---

## 4. Verification Plan
- [x] Failing tests first for each behaviour (Settings values, create sheet, invoice row opens detail, date picker sends ISO 8601, tab bar visibility and `tabPress`).
- [x] `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand` in `tradie-mate-app`; tests, type-check and contrast check in `packages/ui-native`.
- [x] Simulator walkthrough of the changed screens; iPhone build installed.
- [ ] VoiceOver pass on the sheet, picker and job action (needs a person with the phone).
- [ ] Android build (date picker and keyboard behaviour not exercised).

**Found while verifying:** "View PDF" cannot succeed against the deployed API, which has no file storage configured and answers with a `file://` path. The app says the PDF is not available.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-12-09
- **Notes / Attached conditions:** Option A approved as written. Also fix the two bugs noted beside it: the Earnings chart drops every point after the 14th, and the Invoices "Pending" total leaves out overdue invoices.
