# ADR: Build the missing app screens from the existing DS set (prototype UI)

## Metadata
- **Date created:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app`
- **Related spec:** N/A. Design source: the 390px app artboards in `design/` (AddExpense, Expenses, TaxReport, Quote, PayoutSetup, Readiness, Invite, Account, Knockoff, SnapDocket, Backlog, Deadlines, CashPaid, Offline). Related: [the mobile component set ADR](./2026-11-28-mobile-ui-component-library.md).

---

## 1. Context & Problem to solve
- The 2026-11-29 audit (components only) concluded: **the app DS has all 37 components, none missing** for any app artboard. What's missing is **screens** not yet built — just assembly from existing components.
- Screens that **already exist**: Jobs/JobDetail/NewJob/QuickJob, Invoice(s)/Payment/Signature, Customers/CustomerDetail, Documents, Earnings, Notifications, Profile, Reviews, Team, Integrations, Calendar, Supplies, Dashboard, auth (Login/Register/OTP/ABN/TradeType/ForgotPassword/Phone), SyncHealth, Language, VoiceAgent.
- Screens that are **missing** (artboard exists, screen doesn't) — grouped by the spec's feature group:
  - **Group F (expenses + tax):** `AddExpense`, `Expenses`, `TaxReport`.
  - **Quoting:** `Quote` (a dedicated quote screen; only Invoice exists now).
  - **Getting paid / readiness:** `PayoutSetup`, `Readiness`.
  - **Customers + invite:** `Invite` (pick contacts to invite).
  - **Account:** `Account` (the root of the Profile tab, a grid of tiles + rows).
  - **Schedule / backlog:** `Knockoff` (working hours + days of the week), `Backlog` (outstanding work), `Deadlines` (due dates).
  - **Payment extras:** `SnapDocket` (photograph a receipt → split into line items), `CashPaid` (confirm a cash payment).
  - **Status:** `Offline` (no-connection / sync queue screen).
- **No new screen is built** for artboards that are variants of an existing screen: `Verify`≈OTPScreen, `PayOptions`/`TapToPay`≈PaymentScreen, `Settings`≈the existing Profile/Settings, `Main`≈Dashboard, `NewPassword`/`SignInEmail` are style playgrounds (not real auth screens).

### Constraints
- The backend is in the middle of **migrating off Supabase** (a separate session: `src/services/supabase.ts` was deleted, `jest.setup.js` still mocks it). To avoid entangling that unfinished work, the new screens are built as **prototype UI, NOT yet wired to the API** — using static sample data in the screen, the same way we did for web. (Wiring the API is its own follow-up.)
- Every screen uses components from `src/components/ds` + theme tokens; no new components; no raw colours/hex; dark mode through the existing theme.
- Accessibility to the app standard: `Screen`+`NavHeader`, `accessibilityRole/Label`, touch targets ≥44, `prefers-reduced-motion`.

---

## 2. Proposed approach & Trade-offs

### Option A (Chosen): Build prototype screens with sample data, wired into the appropriate navigator
- **Technical description:**
  - Each screen is one file at `src/screens/<group>/<Name>Screen.tsx`, assembled from the DS (`Screen`, `NavHeader`/`LargeTitle`, `Card`, `ListRow`, `Chip`, `FieldRow`, `Money`, `SegmentedControl`, `DayPicker`, `SelectableRow`, `StatStrip`, `Banner`, `ProgressSegments`, `SlideAction`…).
  - Static sample data (consts in the file) — no calls to `apiService`/react-query. Buttons go to another screen or are a no-op with an `accessibilityHint`.
  - **Navigator wiring:**
    - Group F: add an `ExpensesNavigator` stack (Expenses → AddExpense, TaxReport) hung under the Profile or Invoices tab (settle while coding; default: Profile).
    - `Quote`: add to `InvoicesNavigator` (or JobsNavigator).
    - `PayoutSetup`, `Readiness`, `Invite`, `Account`: under `ProfileNavigator`.
    - `Knockoff`, `Backlog`, `Deadlines`: under `JobsNavigator`/`CalendarScreen`.
    - `SnapDocket`, `CashPaid`: under `InvoicesNavigator` (the payment flow).
    - `Offline`: a status/overlay component, or one demo screen in `dev`.
  - Add the route types to `src/app/navigation/types.ts`.
  - All new screens are also listed in `DesignCatalogScreen` (dev) for quick review.
- **Advantages:** doesn't touch the migrating backend; fast; matches the design; uses the approved DS correctly.
- **Disadvantages / Trade-offs:** the sample data must be replaced by the API later; many new routes to declare types for.
- **Risks & mitigations:** the app's `npm test` is **already red** because `@supabase/supabase-js` is missing in `jest.setup.js` (the other session's migration work) — not caused by the new screens; I'll run `type-check` + `lint` (0 errors required) and note clearly that the red tests are a pre-existing cause, not fixing `jest.setup` outside scope.

### Option B (considered): build with the API wired at the same time
- **Why not chosen:** the backend is migrating off Supabase; wiring the API now is fragile and collides with the unfinished work. Split the prototype first, wire later.

---

## 3. Pre-Decision Human Accessibility & UX Audit
- **Semantics:** each screen has one title (`NavHeader title` or `LargeTitle` role header); lists use `FlatList`/rows with an `accessibilityRole`; buttons/fields have an `accessibilityLabel`.
- **Keyboard/Focus:** forms (AddExpense, Quote) use the standard `TextField`/`FieldRow`/`AmountField`, focus order follows the DOM; the NavHeader back button is 44px.
- **Visual/Motor:** colours/text from the theme (reaching AA as in the mobile ADR). Touch targets ≥44 (chip 44, day toggle 44, row ≥60). Status (overdue, owing, offline) uses dot + text, not colour alone. `Readiness`/`ProgressSegments` have accompanying text labels.
- **Reduced motion:** respect Reduce Motion for all animation (SlideAction, skeleton).
- **Dark mode:** every screen renders correctly in both schemes via the theme (most artboards have a *Dark variant).

---

## 4. Test & Verification Plan
- [ ] `npm run type-check` (0 errors) and `npm run lint` (0 errors) for `tradie-mate-app`.
- [ ] `npm test -- --runInBand`: run and record; if it's red because `@supabase/supabase-js` is missing (a pre-existing cause, unrelated to the new screens) then state so clearly, and don't fix `jest.setup.js` within this scope.
- [ ] Each new screen appears in `DesignCatalogScreen` for UI review.
- [ ] Manual testing: navigate into/out of each screen, VoiceOver labels (note it if a real device wasn't used — Metro/jest only on this environment).

### Follow-up (outside this ADR's scope)
- Wire the API for the screens once the backend migration is done (expenses, tax report, quote, payout, invite contacts…).
- Connect `Offline` to the real sync status (WatermelonDB/NetInfo).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date approved:** 2026-11-29
- **Notes / Attached conditions:** Approved in chat ("Approve the ADR, build all 14 app screens"). Scope is Option A: 14 prototype UI screens (not yet wired to the API), assembled from the existing DS, wired into navigators, added to the DesignCatalog. The user asked to use the CLI (Codex) to save tokens.
