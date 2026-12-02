# ADR-0032: Sync mobile bottom tab bar to the design system (4 tabs)

## Metadata
- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-app`
- **Related spec:** `docs/design/design-rules.json` (tabBar / navHeader / largeTitle), [`docs/TradieMate — Feature Guide and Product Specification.md`](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [ADR-0031](2026-12-01-app-screen-completion-mock.md) (DS library), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (scope freeze)

---

## 1. Context & Problem to Solve

The app's bottom navigation currently shows **6 tabs** — Dashboard, Jobs, Calendar, Invoices,
Notifications, Profile (`src/app/navigation/AppNavigator.tsx:42-47`). This deviates from the
design system, which specifies **4 tabs**:

- `docs/design/design-rules.json:163` — `"tabBar": "4 tabs (Today, Jobs, Invoices, Profile), 60px tall, icon 24 + label 12px/500 subtle; active ink weight 600; hairline top"`.
- The audited DS component `src/components/ds/BottomTabBar.tsx` already ships `DEFAULT_TABS` =
  Today, Jobs, Invoices, Profile (icons home / briefcase / receipt / user), but it is **not wired
  into the navigator**. `AppNavigator` instead uses React Navigation's default JS tab bar with
  `react-native-vector-icons/MaterialCommunityIcons` and the legacy `Colors` constants.

Problems with the current 6-tab bar:
1. Off-spec tab count and styling (legacy icons/colors, not the DS tokens).
2. Six items exceed the 5-item comfort limit of a native iOS `UITabBar`; this blocks a future
   move to a native Liquid Glass tab bar (it would collapse into a "More" tab on iPhone).
3. Notifications and Calendar are reachable **only** via the tab bar (no other entry points exist
   in `src`), so removing them requires new, discoverable homes.

**Scope check (ADR-0015):** this is an in-scope UI alignment. It adds no workspace, package,
provider, Core route group, or DB table, and it *reduces* the navigation surface. It follows the
normal Stage 2 workflow (this ADR + human approval), not a scope-expansion approval.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): 4 DS tabs; relocate Notifications and Calendar off the bar
- **Technical description:**
  - Wire the DS `BottomTabBar` into `Tab.Navigator` via the `tabBar` prop, mapping
    `state.routes` → `items` and `state.index` → `activeKey`. Tabs: **Today, Jobs, Invoices,
    Profile** (DS icons home / briefcase / receipt / user; 60px tall, hairline top, icon 24 +
    label 12/500, active weight 600 — exactly the `tabBar` token).
  - Relabel the `Dashboard` route/tab to **Today** to match the DS label.
  - Turn the Today tab into a small stack (`TodayNavigator`): `Dashboard`, `Notifications`,
    `Calendar`. Update `AppTabParamList` to 4 tabs and add `TodayStackParamList`.
  - **Notifications** → a 44px bell `IconButton` in the Dashboard header (right side, beside the
    existing `SyncIndicator`), with an unread dot + spoken count, navigating to `Notifications`.
    Matches the feature guide ("Unread shown with a dot").
  - **Calendar** → a labelled entry from the Dashboard header (calendar `IconButton`) navigating
    to `Calendar`. Both screens are kept, just pushed on the Today stack instead of being tabs.
- **Advantages:** matches the DS exactly; reuses the audited `BottomTabBar` / `IconButton` /
  `Icon` (bell, calendar already exist); ≤5 tabs keeps the native Liquid Glass path open;
  Notifications/Calendar stay reachable with clear, labelled entry points.
- **Disadvantages / Trade-offs:** Notifications and Calendar lose their dedicated tab (one extra
  tap to reach); the Dashboard header gains two icon buttons (must stay uncluttered and ≥44px).
- **Risks & mitigations:**
  - *Lost discoverability* → bell with unread dot is a familiar pattern; Calendar gets a labelled
    header button; both verified reachable in the manual pass.
  - *Broken navigation references* → audit confirmed no `navigate('Notifications'/'Calendar')`
    or deep-link `screen:` references outside the tab bar; re-grep during implementation.
  - *Header crowding on small screens* → keep SyncIndicator + bell + calendar within the header
    row, each ≥44px, truncation-safe; verify on a 390×844 board.

### Option B (Alternative considered): Keep 6 tabs, only restyle to DS tokens
- **Reason for not choosing it:** still violates the explicit 4-tab rule and keeps the >5-item
  native "More" problem; does not actually sync the information architecture to the design.

### Option C (Alternative considered): 5 tabs (drop Notifications, keep Calendar)
- **Reason for not choosing it:** the DS specifies 4, not 5; Calendar is a secondary view of
  scheduled jobs and fits better as a Dashboard entry than a permanent tab.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Tab bar keeps `accessibilityRole="tablist"`; each tab `accessibilityRole="tab"` with
  `accessibilityLabel` (label + optional "N new") and `accessibilityState={{ selected }}`
  (already implemented in `BottomTabBar.tsx`).
- Bell entry: `IconButton` with `accessibilityRole="button"` and a dynamic label, e.g.
  "Notifications, 3 unread" (count spoken, not colour-only). Calendar entry labelled "Calendar".
- Pushed Notifications/Calendar screens use `NavHeader` with `accessibilityRole="header"` title
  and a labelled 44px back button ("Back to Today").

### 3.2. Keyboard & Navigation
- Native `Pressable`/`IconButton` controls keep the platform focus order; tab selection follows
  reading order (Today → Jobs → Invoices → Profile).
- Pushed screens are standard stack pushes with a back control; no modal focus trap introduced.
- No new keyboard shortcuts.

### 3.3. Visual, Cognitive & Motor
- Contrast uses the existing AA DS tokens (active ink vs `textSubtle`, hairline top); no new
  colours introduced.
- Touch targets: tabs are 60px tall and flex-wide (≥44px); header bell/calendar `IconButton`
  ≥44×44px (`size.touch`).
- Unread state is a dot **plus** a spoken/visible count, never colour alone.
- DS components already respect Reduce Motion (`useReducedMotion`); the tab bar has no animation.

---

## 4. Verification Plan
- [ ] `npm run type-check` (tradie-mate-app) — passes.
- [ ] `npm run lint` — 0 errors (pre-existing warnings only).
- [ ] `npm test -- --runInBand` — passes.
- [ ] Manual VoiceOver/TalkBack: tab labels/selected state, bell unread count, Calendar label,
      back navigation from Notifications/Calendar.
- [ ] Visual pass light + dark on a 390×844 board: 4 tabs, hairline top, header not crowded.
- [ ] Confirm Notifications and Calendar are reachable only via their new entry points and render.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User (chat request, 2026-12-01)
- **Date approved:** 2026-12-01
- **Notes / Attached conditions:** User selected "Duyệt — làm 4 tab" (Option A): Today, Jobs,
  Invoices, Profile; Notifications → header bell with unread dot; Calendar → labelled header
  entry. Both screens kept on the Today stack.