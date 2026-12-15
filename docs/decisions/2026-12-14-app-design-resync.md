# ADR-0057: Re-sync the mobile app screens to the design boards (dev sample data where no API)

## Metadata
- **Date created:** 2026-12-14
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app`, `packages/ui-native` (one layout fix)
- **Related spec:** `docs/design/*.dc.html`, `docs/design/design-rules.json`, [ADR-0049](./2026-12-09-app-design-parity-fixes.md), [ADR-0050](./2026-12-10-app-launch-screens-wiring.md), [ADR-0051](./2026-12-11-app-design-parity-dark-mode-and-launch-polish.md)

---

## 1. Context & Problem to Solve
A side-by-side check on 2026-12-14 (iPhone 17 simulator, light mode, real dev data vs the rendered `.dc.html` boards) found that none of the 15 main screens fully match their board, although `docs/design/app-wired-vs-design-audit.md` rates most of them "Khớp". Findings:

- **Bugs:** Expenses footer button runs edge to edge and covers the GST note; Invoices "To collect" includes drafts and "Paid" sums all time; `LargeTitle` adds its 52 pt top padding on top of the safe-area inset, so tab titles sit ~60 pt too low; Today shows 24 h times while Jobs/JobDetail show 12 h; the same job status has different colours on different screens; Tax report prints "GST to pay -$89.10".
- **Unapproved drift:** Today next-job card hierarchy and stat labels; Jobs day grouping and row subtitle; New Job form pattern; Payout setup checklist; Notifications inline actions and deep links; Account Contact/ABN; Earnings Recent list; Expenses month summary and Tax report row; Customers search copy.

The API must not change in this work. Several board elements have no API behind them (travel time, payout checklist status, receipts, contact on-app counts, notification actions' targets).

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Re-sync layout and copy; wire real data where an endpoint exists; dev-only sample data elsewhere
- **Layout and copy follow the board** for each screen in §1, using existing `@tradiemate/ui-native` components.
- **Real data first.** If an existing Core endpoint returns the value, use it.
- **No API → sample data in `__DEV__` builds only.** Sample values live in `src/sample/*.ts` and are read through `devSample()`, which returns `undefined` in release builds. In release the element is hidden (or shows its honest empty state). This keeps the product spec rule "no invented reviews or numbers" (Feature Guide, Decisions: Placeholder content) and ADR-0051's "never invent a delta" for real users, while dev builds show the full board for design review.
- **Approved deviations stay.** Anything an earlier ADR approved on purpose (ADR-0049 A1/A3/A6, ADR-0050 Items 1–2, ADR-0051 Slices 1–6, ADR-0047) is not reverted.
- **Out of launch scope stays out:** Knock-off, Quote, Deadlines, Money owed, Snap a docket, Invite flows (ADR-0051).
- **Shared fixes:** `LargeTitle` top padding becomes `max(0, 52 − safe-area top − 8)` so the title sits where the board puts it; one `jobStatusDisplay()` helper gives every screen the same status words and tones (board: Confirmed = green dot + muted text); one `formatClock()` gives 12 h times everywhere.
- **Advantages:** design parity in dev, honest UI in release, no API work, easy to delete samples once endpoints exist (one folder).
- **Trade-offs:** release builds still miss some board elements until APIs exist; dev and release look different on those screens.

### Option B (Alternative considered): Show sample data in release too
- **Reason for not choosing it:** contradicts the spec rule against invented numbers and ADR-0051, and would show tradies wrong money figures.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Titles keep `accessibilityRole="header"`; section labels use `SectionLabel` (header role) instead of plain text where the board has a section.
- Status is always words + dot (`StatusText`), never colour alone; the shared helper keeps the same words for the same status on every screen.
- Rows that navigate keep `accessibilityRole="button"` and a label that includes the row's value (e.g. "Customers, 6 customers").
- Notification inline actions are real buttons with their own labels ("Accept job", "View details", "Renew now").

### 3.2. Keyboard & Navigation
- No new overlays or traps. Focus order follows the visual order of the board. Tapping a notification opens its job or document when the notification carries that reference.

### 3.3. Visual, Cognitive & Motor
- Colours only from theme tokens (light and dark), WCAG AA kept (ui-native `contrast.test.ts`).
- Touch targets stay ≥ 44 pt (`t.size.touch`); primary buttons 52–56 pt.
- 12 h times ("8:00 AM") everywhere, matching the board and Australian usage.
- Refund state reads "GST refund (BAS estimate)" instead of a negative "to pay".
- No new animation; Reduce Motion unaffected.

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors, 23 warnings), `npm test -- --runInBand` (37 suites, 337 tests).
- [x] `packages/ui-native`: `npx jest` (43 suites, 395 tests).
- [x] Re-capture the 15 screens on the iPhone 17 simulator and compare against the boards (independent review of before/after pairs).

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat instruction)
- **Date approved:** 2026-12-14
- **Notes / Attached conditions:** Instruction in chat: "sync lại giúp tôi nhé, api kệ nhé cái nào có thì wire không thì để dummy data nhé". Dummy data is limited to `__DEV__` builds so release builds never show invented figures (spec rule); approved deviations from earlier ADRs are kept.
