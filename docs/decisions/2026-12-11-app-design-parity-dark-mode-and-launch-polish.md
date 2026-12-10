# ADR-0051: App design parity, system dark mode, and remaining launch polish

## Metadata
- **Date created:** 2026-12-11
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-app` (screens, navigators, theme root, tests) · `packages/ui-native` (minor bug fix / components only if needed, with light+dark & contrast tests) · `tradie-mate-api` (no change in Slices 1–6; Slice 7 Quotes marked for separate API/scope decision)
- **Related spec:** `docs/design/app-wired-vs-design-audit.md`, `docs/design/design-rules.json` (v2.2), `docs/TradieMate — Feature Guide and Product Specification.md`
- **Related decisions:** ADR-0015 (scope freeze & B8), ADR-0047 (expenses + tax), ADR-0049 (app design parity fixes), ADR-0050 (app launch screens wiring)

---

## 1. Context & Problem to Solve

The full 35-pair (70 Light + Dark board) visual and API audit in `docs/design/app-wired-vs-design-audit.md` (2026-12-11, Release build on iPhone 17 simulator in Light and Dark mode vs rendered `.dc.html` boards) confirmed that Core API wiring for launch features is largely complete after ADR-0050, but significant visual, dark-mode, and layout gaps remain:

1. **Dark mode is blocked globally:** `src/app/App.tsx` pins `<ThemeProvider scheme="light">` and `<StatusBar barStyle="dark-content" />`. Even screens wrapped in navigator `renderPrototype` (`Expenses`, `AddExpense`, `TaxReport`, `Settings`, `PayoutSetup`, `Website`) leak a **white bottom home-indicator bar** in dark mode because the app root remains light.
2. **9 screens still import legacy `constants/colors.ts` (light-only hardcoded hexes):**
   - 4 in-scope boards: `DocumentsScreen`, `EarningsScreen`, `NotificationsScreen`, `SignatureScreen`.
   - 5 secondary/board-less screens: `LanguageScreen`, `CalendarScreen`, `TeamScreen`, `SuppliesScreen`, `ReviewsScreen`.
3. **Live UI bugs & `design-rules.json` v2.2 violations:**
   - `CustomersScreen`: search `TextField` placeholder (`"Search name, phone or suburb"`) is **clipped vertically** on iPhone 17, and customer status uses filled `<Pill>` badges instead of 7px dot + text (`design-rules.json`: *"7px dot plus text, no filled badges"*).
   - `WebsiteScreen`: bottom item subtitle (`"Customers book and pay you from your site."`) is clipped by the sticky footer.
4. **Major layout divergence from boards:**
   - `ProfileScreen` (legacy "Account & Plan" list) is mounted as the `Profile` tab root instead of the `Account.dc.html` layout (`AccountScreen` is still an unlinked hardcoded prototype).
   - `DocumentsScreen`, `EarningsScreen`, `NotificationsScreen`, and `SignatureScreen` still use pre-DS-v2 cards/icons/colours rather than `@tradiemate/ui-native` patterns (`ListRow`, `StatusText`, `Banner`, `BarChart`, `StatStrip`, `InboxItem`, `SignaturePad`).
   - `JobListScreen`, `InvoiceListScreen`, `PaymentScreen`, `OTPScreen`, and `DashboardScreen` (offline banner) have medium visual divergences from their boards.
5. **Quotes (ADR-0015 B8 priority):** Still shows `"Quotes are coming soon"` because Core has no app create/list/send quote endpoints or customer web accept flow yet.

Constraints:
- **No invented data.** Every figure, status, and list item comes from real Core APIs; loading, empty, error, and offline states are explicit.
- **No new DB tables, route groups, or external providers** in Slices 1–6 (ADR-0015 B1–B3).
- **Zero hard-coded colours:** All screens use `@tradiemate/ui-native` tokens and components (light + dark verified against `design-rules.json` v2.2 WCAG AA contrast).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Execute 6 frontend-only parity slices in priority order; keep Slice 7 (Quotes API) as an explicit decision gate

Build order (one commit or small group per slice, TDD red→green, full checks + Release simulator Light & Dark visual comparison per slice):

#### Slice 1 — Customers bug fix & B8 polish (`CustomersScreen`, `ExpensesScreen`, `TaxReportScreen`, `WebsiteScreen`)
- **Screens:** `src/screens/customers/CustomersScreen.tsx`, `packages/ui-native/src/components/TextField.tsx` (if root cause of placeholder clipping is in `TextField`), `src/screens/profile/WebsiteScreen.tsx`, and minor polish on `ExpensesScreen`/`AddExpenseScreen`/`TaxReportScreen`.
- **Design changes:**
  - Fix vertical clipping of the search `TextField` placeholder on iPhone 17 (root-cause in `TextField` padding/lineHeight/height, with unit test).
  - Replace filled `<Pill>` status badges in `CustomersScreen` with `StatusText` (7px green dot + `"On the app"`, or muted `"Not invited"` + secondary `"Invite"` button) matching `Customers.dc.html` / `CustomersDark.dc.html` and `design-rules.json`.
  - Add bottom padding in `WebsiteScreen` scroll content so `"Bookings and payments as now"` is never clipped by the sticky footer.
  - On `ExpensesScreen`, optionally add a quiet top summary computed strictly from loaded/returned data (never invented) — or keep exact list rows if paginated — and ensure clean spacing in both Light and Dark.
- **API:** Existing `GET /customers`, `GET/POST/PATCH /customers/:id`, `GET/POST/DELETE /earnings/expenses`, `GET /earnings/tax-report`. No API changes.
- **States:** Existing loading, empty, error+retry, offline states preserved and verified in Light + Dark.
- **Tests:** `packages/ui-native` TextField test + `CustomersScreen` test verifying dot+text status (no filled pill), invite share action, empty/error states.
- **A11y:** Search field retains `accessibilityRole="search"` + clear label; status uses text + dot (never colour alone); touch targets ≥ 44pt.

#### Slice 2 — Documents & Earnings design parity (`DocumentsScreen`, `EarningsScreen`)
- **Screens:** `src/screens/documents/DocumentsScreen.tsx`, `src/screens/earnings/EarningsScreen.tsx`.
- **Design changes:**
  - **Remove `constants/colors.ts`** from both screens and rewrite purely with `@tradiemate/ui-native` tokens (`makeStyles`, `Screen`, `NavHeader`, `Banner`, `ListGroup`, `ListRow`, `StatusText`, `Button`, `ScreenFooter`, `SegmentedControl`, `HeroValue`, `BarChart`, `StatStrip`).
  - **`DocumentsScreen` (`Documents.dc.html` / `DocumentsDark.dc.html`):**
    - Subtitle `"Keep these current to receive jobs."`
    - When any document is `EXPIRED`, show `Banner` (`tone="danger"`, `role="alert"`) naming the expired document.
    - Flat 72pt hairline-divided rows for each required document type (`Trade Licence`, `Public Liability Insurance`, `White Card`, `Police Check`) with expiry subtitle, 7px dot + text status (`Checked` / `Expiring soon` / `Pending review` / `Expired` / `Not uploaded`), and tappable row to upload/replace that document (plus single pinned primary CTA `"Upload document"` in `ScreenFooter` that opens an `ActionSheet` to pick which document type to upload, reusing the existing `@react-native-documents/picker` + `POST /documents/upload` logic from ADR-0050).
    - Drop the legacy blue info box and green progress bar card (violated `design-rules.json`).
  - **`EarningsScreen` (`Earnings.dc.html` / `EarningsDark.dc.html`):**
    - `SegmentedControl` (`Week / Month / Year`), `HeroValue` (`Earned this week/month/year, incl. GST`), `BarChart` from `@tradiemate/ui-native` (preserving all 31 days & spoken `accessibilityLabel`s from ADR-0049), 3-column `StatStrip` (`Jobs`, `Avg job`, `Pending payout` — using real API fields, never inventing Hours or delta %), owner-only `Request Early Payout` + `Payouts` history section (from ADR-0050).
- **API:** Existing `GET /documents`, `POST /documents/upload`, `GET /earnings/stats`, `GET/POST /earnings/payouts`.
- **States:** Loading spinner, empty (`No payouts yet`, `Not uploaded`), error inline + retry, `403` plain text, offline upload disabled (`Connect to upload`).
- **Tests:** Preserve and extend `documentsUpload.test.tsx`, `earningsPayouts.test.tsx`, `designParity.test.tsx`, `hotfixes.test.tsx` (test both Light and Dark theme rendering without crashing + exact API payloads).
- **A11y:** Expired banner uses `accessibilityLiveRegion="polite"`; every document row and Upload CTA has explicit object-named labels (`Upload Trade Licence`); status always dot + text.

#### Slice 3 — Notifications & Signature design parity (`NotificationsScreen`, `SignatureScreen`)
- **Screens:** `src/screens/notifications/NotificationsScreen.tsx`, `src/screens/invoices/SignatureScreen.tsx`.
- **Design changes:**
  - **Remove `constants/colors.ts`** from both screens.
  - **`NotificationsScreen` (`Notifications.dc.html` / `NotificationsDark.dc.html`):**
    - `NavHeader` with title `"Inbox"` and right text action `"Mark all read"` (when unread > 0).
    - Group notifications into `Today` and `Earlier` sections (`SectionLabel`) using `@tradiemate/ui-native` `InboxItem` (7px filled green dot for unread, hollow ring for read, relative time right-aligned, hairline dividers).
  - **`SignatureScreen` (`Signature.dc.html` / `SignatureDark.dc.html`):**
    - Use `@tradiemate/ui-native` tokens & `Screen`/`NavHeader`/`ScreenFooter` + header summary (amount/context if passed in route params, never invented), signature card with `Clear` text action top-right, baseline hint `"Sign above the line"`, pinned primary `"Done"` button calling `PATCH /invoices/:id/signature`.
- **API:** Existing `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `PATCH /invoices/:id/signature`.
- **States:** Loading, empty (`All caught up`), error + retry, offline handling, empty-signature validation before submit.
- **Tests:** Unit tests for Notifications grouping/mark-read/mark-all-read/empty/error and Signature submit/clear/error.
- **A11y:** Unread state announced in row `accessibilityLabel` (e.g. `"Unread, Payment received, ..."`), `Mark all read` min 44pt touch target, signature canvas has clear label & `Clear` button.

#### Slice 4 — Enable full-app System Dark Mode & migrate remaining 5 legacy-colour screens
- **Screens:** `src/app/App.tsx`, navigators (`ProfileNavigator`, `JobsNavigator`, `InvoicesNavigator`), `LanguageScreen.tsx`, `CalendarScreen.tsx`, `TeamScreen.tsx`, `SuppliesScreen.tsx`, `ReviewsScreen.tsx`, `SettingsScreen.tsx` (optional Appearance selector stored in MMKV: `System / Light / Dark` — defaults to `System`).
- **Design changes:**
  - Migrate the remaining 5 board-less screens (`Language`, `Calendar`, `Team`, `Supplies`, `Reviews`) off `constants/colors.ts` onto `@tradiemate/ui-native` `makeStyles` / `useTheme` tokens so **0 screens** import `constants/colors.ts`.
  - Switch `App.tsx` from `<ThemeProvider scheme="light">` to `scheme="system"` (or user-selected `system | light | dark` from MMKV), make `<StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />` dynamic, set NavigationContainer theme background to `colors.bg` (eliminating the white bottom home-indicator bar in Dark mode), and remove redundant `renderPrototype` `<ThemeProvider>` wrappers in navigators.
- **API:** No API changes (all existing calls on those 5 screens untouched).
- **States:** Preserved across all 5 screens; Dark mode contrast verified via `packages/ui-native` contrast suite + simulator Dark screenshots.
- **Tests:** Theme/dark-mode rendering test + existing tests for all 5 screens (`LanguageScreen.test.tsx`, `hotfixes.test.tsx`).
- **A11y:** All dark tokens follow `design-rules.json` v2.2 (`darkCanvas #121211`, `darkSurface #1C1C1A`, `darkFill #242422`, `darkText #F2F1EC`, `darkMuted #A3A19A`, `darkGreen #6FBF8A`, `darkWarn #E0A24A`, `darkDanger #F08A87` — all ≥ 4.5:1 AA).

#### Slice 5 — Account tab parity (`ProfileScreen` → real-data `AccountScreen`) + `ReadinessScreen`
- **Screens:** `src/screens/profile/AccountScreen.tsx`, `src/screens/profile/ProfileNavigator.tsx`, `src/screens/profile/ReadinessScreen.tsx` (retain `ProfileScreen` or move Plan & Billing to a dedicated pushed route `BillingPlan` reachable from `Account` so no existing billing/upgrade/portal functionality is lost!).
- **Design changes:**
  - Wire `AccountScreen` to real data (`useAuthStore` user name/email/phone/business/ABN/tradeType, `GET /customers` count, `GET /documents` + `GET /onboarding/status` readiness count, `useEntitlements` plan summary, real `handleLogout` with offline-queue guard from `ProfileScreen`).
  - Match `Account.dc.html` / `AccountDark.dc.html`: `LargeTitle` + 52px `Avatar`, readiness row (taps to real `ReadinessScreen`), 4 quick tiles (`Documents`, `Earnings`, `Expenses`, `Settings`), `Account info` `ListGroup` (`Customers`, `Get paid`, `Plan & billing`, `Your website`, `Reviews`, `Integrations`, `Language`, `Sync health`, `Contact`, `Business`, plus `Team` only if existing behavior preserved), and `Sign out` action.
  - If `profileContext.availableProfiles.length > 1`, show a profile switcher row calling `POST /auth/profile`; otherwise omit.
  - Wire `ReadinessScreen` to real `GET /onboarding/status` + `GET /documents` + `GET /auth/me` (no hardcoded `4 of 7 ready` or `Dave's Plumbing`).
- **API:** Existing `GET /auth/me`, `GET /customers`, `GET /documents`, `GET /onboarding/status`, `GET /billing/subscription`, `POST /auth/logout`, `POST /auth/profile` (when >1 profile).
- **States:** Loading skeletons/placeholders (never fake `Dave Mitchell` data), graceful fallback when any sub-query fails, offline sign-out guard preserved.
- **Tests:** `AccountScreen` tests (real user/business data, tile navigation, sign-out with/without queued offline items, multi-profile switch) + `ReadinessScreen` tests (real document/ABN statuses).
- **A11y:** Every tile and list row ≥ 44pt, `accessibilityRole="button"`, clear labels, avatar decorative/grouped with name.

#### Slice 6 — High-traffic screens parity polish (`Today` offline banner, `Jobs`, `Invoices`, `Payment` + `CashPaid`, `OTP`)
- **Screens:** `src/screens/dashboard/DashboardScreen.tsx`, `src/screens/jobs/JobListScreen.tsx`, `src/screens/invoices/InvoiceListScreen.tsx`, `src/screens/invoices/PaymentScreen.tsx`, `src/screens/auth/OTPScreen.tsx`.
- **Design changes:**
  - **`DashboardScreen` (`Main` + `Offline`):** When offline, show the `Offline.dc.html` banner (`"You're offline · N changes will sync when you're back in range"`) and `"Waiting to sync"` queue preview rows; refine Next Up card styling to flat `#F3F2EE` / `darkSurface` (`design-rules.json`: no border on fill cards).
  - **`JobListScreen` (`Jobs.dc.html` / `JobsDark.dc.html`):** Large title `"Jobs"` + search icon toggle, `SegmentedControl` (`Upcoming / Done / All`), 12h time + duration + left green bar for next upcoming job, floating `+` `Fab` opening the create sheet (Quick job / New job).
  - **`InvoiceListScreen` (`Invoices.dc.html` / `InvoicesDark.dc.html`):** 2-column summary (`To collect` including sent+overdue, `Paid this week` / `Collected`), `SegmentedControl` (`Unpaid / Paid / Drafts`), clean rows with dot + text status (`Overdue N days` / `Awaiting payment` / `Paid` / `Draft`).
  - **`PaymentScreen` (`TapToPay.dc.html` + `CashPaid.dc.html`):** Use `@tradiemate/ui-native` `TapToPayStatus` card in the center; on cash/card completion render the `CashPaid.dc.html` confirmation view (check circle, `"Paid in cash"` / `"Paid by card"`, key-value breakdown `Amount received`, `GST included`, `Card fee`, `"Counted in Earnings and tax report"`, `"Done"` CTA).
  - **`OTPScreen` (`Verify.dc.html` / `VerifyDark.dc.html`):** Replace single `TextField` with `@tradiemate/ui-native` `OtpInput` (6 boxes, 64px high) + `NavHeader` back button, preserving iOS `oneTimeCode` / Android `sms-otp` autofill and error/cooldown behavior.
- **API:** Existing APIs only (`GET /jobs`, `GET /invoices`, `POST /payments/*`, `POST /auth/otp/*`).
- **States:** Loading, empty per tab/filter, error + retry, offline banner & cash queue.
- **Tests:** Update/add TDD tests for each screen's filter switching, offline banner, CashPaid confirmation view, and 6-box OTP entry.
- **A11y:** Segmented tabs use `accessibilityRole="tab"` + `selected`; `OtpInput` announces digit position & errors via `AccessibilityInfo.announceForAccessibility`; touch targets ≥ 44/48pt.

#### Slice 7 — Quotes (B8 Launch Priority) — **DECISION GATE (requires backend API)**
- **Why flagged separately:** `Quote.dc.html` (`QuoteScreen.tsx`) is currently `"Quotes are coming soon"`. Core DB tables (`quotes`, `quote_items`, `quote_events`) already exist, and Panel has read-only `/internal/orgs/:orgId/quotes*` routes, **but Core has no app endpoints** to create/list/get/send a quote or customer web accept/decline endpoints.
- **Needs human decision before coding Slice 7:**
  1. **Route group (ADR-0015 B3):** Mount app quote routes under an existing active route group (`/invoices/quotes*` or `/jobs/:id/quotes*`) to stay strictly under B3, OR explicitly approve adding a `quotes` route group?
  2. **Scope of v1:** App create + list + get + mark-sent (SMS/email link with hashed token) + public web accept/decline page → auto-create/confirm job, OR app-only create/list/draft first?
  3. **No DB migration planned** if existing `quotes` / `quote_items` / `quote_events` columns suffice (will verify schema before proposing any migration).

#### Explicitly NOT built in this ADR (out of launch scope per ADR-0015 / ADR-0050)
- `SnapDocket` (no OCR docket API; prototype stays unlinked).
- `Knockoff` (no quiet-hours/auto-reply API; prototype stays unlinked).
- `Deadlines` (no custom deadlines API; prototype stays unlinked).
- `Backlog` ("Money owed" — depends on Quotes + bulk customer reminders; `InvoiceList` covers unpaid/overdue).
- `Invite` (`InviteScreen` — governed by separate pending ADR `2026-11-28-mobile-invite-screen.md`).
- `POST /jobs/:id/approve-completion` (API is no-op; Team approval frozen per ADR-0015 B4).
- `GET /auth/methods`, `POST/DELETE /auth/link|unlink/:provider` (intentionally `410` until Auth step 5).
- Team & Enterprise expansions (`/admin/group`, `/admin/jobs/assign`, `/enterprise/jobs*` — frozen per ADR-0015 B4 & §4).

- **Advantages:** Achieves full Light + Dark design parity across every launch screen using existing `@tradiemate/ui-native` components and existing Core APIs; zero schema risk; incremental, independently testable commits.
- **Disadvantages / Trade-offs:** `AccountScreen` replaces `ProfileScreen` as the tab root (mitigated by preserving Plan & Billing as a pushed screen); `InvoiceDetailScreen` still has no line items until `GET /invoices/:id` is added later; Quotes waits for explicit API scope decision in Slice 7.
- **Risks & mitigations:**
  - Enabling system Dark mode could expose unthemed styles in older screens → mitigated by migrating all 9 `constants/colors.ts` screens BEFORE/WITH flipping `App.tsx` to `scheme="system"` and capturing every screen in Dark mode on iPhone 17 simulator.
  - Existing tests (`hotfixes.test.tsx`, `designParity.test.tsx`) assert specific labels on `EarningsScreen`, `DocumentsScreen`, `JobListScreen`, `InvoiceListScreen` → update/preserve all behavioral assertions with TDD and keep all suites green.

### Option B (Alternative considered): Keep `ThemeProvider scheme="light"` and only fix functional bugs
- **Reason for not choosing it:** Leaves all 35 Dark boards broken, leaves 9 screens on legacy hardcoded colours, and fails the core goal of Light + Dark design parity across the mobile app.

### Option C (Alternative considered): Build all 35 boards including prototypes (`SnapDocket`, `Knockoff`, `Deadlines`, `Backlog`) and new APIs together
- **Reason for not choosing it:** Violates ADR-0015 B3/B4/B8 scope freeze by opening unapproved feature areas and new backend endpoints/tables before finishing launch parity.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Every interactive control uses `@tradiemate/ui-native` `Button`, `IconButton`, `Fab`, `ListRow`, `SegmentedControl`, or `Pressable` with explicit `accessibilityRole` (`"button"`, `"tab"`, `"search"`, `"header"`, `"alert"`).
- Heading hierarchy: one primary screen header (`NavHeader` or `LargeTitle` with `accessibilityRole="header"`), followed by `SectionLabel` (`accessibilityRole="header"`) for subsections (`Today`, `Earlier`, `Payouts`, `Account info`, `Not included`).
- Status indicators (`Documents`, `Customers`, `Jobs`, `Invoices`, `Earnings` payouts, `Readiness`) always pair a 7px dot with descriptive text (`StatusText`), never filled decorative pills or colour alone.
- Dynamic updates (upload errors, mark-paid errors, unread/read toggles, OTP validation errors, offline banner) announce via `AccessibilityInfo.announceForAccessibility` or `accessibilityLiveRegion="polite"`.
- Decorative elements (avatars when paired with full name, `SignInHero` receipt art, decorative icons) are marked `accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"` so VoiceOver reads cleanly without repetition.

### 3.2. Keyboard & Navigation
- Logical top-to-bottom focus order on every form (`Customers` search, `AddExpense`, `NewJob`, `OTP`, `Signature`).
- All modals and `ActionSheet`s set `accessibilityViewIsModal`, offer an explicit `Cancel` button, close on Android back / backdrop / swipe-down, and return focus to the triggering control.
- Every pushed screen retains a `NavHeader` with ≥44pt `Back` / `Close` button; tab bar stays visible only on the 4 tab roots (`Today`, `Jobs`, `Invoices`, `Profile`) and re-tapping returns to root (ADR-0049 A5).
- No custom keyboard shortcuts that conflict with iOS VoiceOver / Full Keyboard Access / Android TalkBack.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** All Light and Dark colours come strictly from `@tradiemate/ui-native` palette (`design-rules.json` v2.2), automatically verified by `packages/ui-native/__tests__/contrast.test.ts` (≥4.5:1 normal text, ≥3:1 large text & non-text UI). Zero `constants/colors.ts` imports remain after Slice 4.
- **Touch targets:** Minimum `44×44pt` on all interactive controls; `48–56pt` on primary buttons, FAB (`56pt`), `SlideAction` (`64pt`), and `ListRow` (`≥60–72pt`) for gloved field use.
- **Clear states & error copy:** Plain Australian English, no jargon, explicit loading/empty/error/offline states, two-step confirmation for irreversible money/destructive actions (delete expense, mark paid, early payout).
- **Reduced motion:** Respect `useReducedMotion()` from `@tradiemate/ui-native` across `ActionSheet`, `SlideAction`, `PasswordLevel`, and any transitions (no new unguarded animations).

---

## 4. Verification Plan
- [x] Per slice (TDD): write failing tests first, implement minimal changes, run:
  - `tradie-mate-app`: `npm run type-check` PASS, `npm run lint` (0 errors, 27 warnings), `npm test -- --runInBand` (32/32 suites, 281/281 tests PASS)
  - `packages/ui-native`: `npx jest` (43/43 suites, 395/395 tests PASS including `contrast.test.ts` and `parity.test.ts`)
  - `tradie-mate-api`: `npm run type-check` PASS, `npm test` (41 passed | 13 skipped DB integration, 210 passed | 61 skipped)
- [x] Release build on iPhone 17 simulator (`AE561EA7-2AED-499B-8063-3278D51BE8A3`) + read-only Maestro flow capturing **both Light and Dark** screenshots for 20 live screens, compared side-by-side against rendered `docs/design/*.dc.html` boards (zero real writes on shared Neon data; simulator reset to Light).
- [x] Update `docs/design/app-wired-vs-design-audit.md` matrix so every in-scope board reflects its final verified status (`khớp` or documented gap).
- [x] N/A Playwright Web (Option A approved; Slice 7 deferred to separate ADR).
- [ ] VoiceOver on physical iPhone & Android: tracked as unverified (no physical device / Android emulator tested).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Date approved:** `2026-12-11`
- **Notes / Attached conditions:** Approved Option A (Slices 1–6: frontend design parity, full-app system dark mode, Account/Readiness wiring, and launch screen polish; no API/DB changes). Slice 7 (Quotes backend API) remains deferred for a separate ADR.
