# ADR-0004: Customers screen (customer directory) for the mobile app

## Metadata
- **Date created:** 2026-11-28
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-app`, `tradie-mate-api`
- **Related spec:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group G: Customers)

---

## 1. Context & Problem to solve

Spec Group G requires a **Customers** screen: a list of customers with their address, contact, job history and total paid; search by name/phone/suburb; edit and notes per customer. The app currently **has no** such screen and **no Customers tab** in navigation (`AppNavigator.tsx` only has Dashboard, Jobs, Calendar, Invoices, Notifications, Profile).

Current state:
- **DB:** the `customers` table already has enough fields (`tradie-mate-api/src/db/schema/customers.ts`): `name, phone, email, address, suburb, state, postcode, notes, totalJobs, totalSpentCents, lastJobAt, source`, with indexes on `tradieId` and `phone`.
- **API:** there is NO dedicated `/customers` route yet. Customer is currently used only nested inside `routes/jobs` and `routes/tradies`.
- **Mockup:** `design/Customers.dc.html` exists — a header count ("38 customers · 12 on the app"), a search box, 3 filter tabs (All / On the app / Not invited), each row: a letter avatar, name, "suburb · N jobs", status (On the app / Not invited + Invite button).
- **Design system:** all the needed components already exist in `tradie-mate-app/src/components/ds/`.

Constraints: follow Design System v2, the Fastify/Drizzle API architecture, mobile React Native CLI, and the tenancy rule "every query filters by the signed-in tradie".

---

## 2. Proposed approach & Trade-offs

### Option A (Proposed): CustomersScreen reads directly from a new `/customers` API (online-first, light cache)

- **Technical description:**
  - **New API** (`tradie-mate-api/src/routes/customers/index.ts`, mount `/customers` + alias `/api/v1/customers`):
    - `GET /customers?search=&filter=all|on_app|not_invited` → returns the list, filtered by `request.tradie.id`.
    - `GET /customers/:id` → detail + job history.
    - `PATCH /customers/:id` → edit contact/notes.
    - Every query filters `eq(customers.tradieId, request.tradie.id)` (tenancy required).
  - **RN screen** (`tradie-mate-app/src/screens/customers/`):
    - `CustomersScreen.tsx`: `Screen` + `NavHeader`, `TextField` (search box), `SegmentedControl` (3 filter tabs), a list of `ListRow` + `Avatar`, `Pill`/`Button` for status/Invite, `EmptyState` when empty, `Fab` to add a customer.
    - `CustomerDetailScreen.tsx`: detail + edit + notes + job history.
    - Register in a `CustomersNavigator` and add a **Customers tab** to `AppNavigator.tsx`.
  - Data: use TanStack Query (already in the app), in-memory cache; no WatermelonDB for customers in the first version (the spec says Customers should be offline — see Option B).
- **Advantages:** quick to ship the screen, reuses nearly all components; the API is compact and tenancy-correct.
- **Disadvantages / Trade-offs:** not fully offline as spec Group G wants (customers viewable offline). The first version only caches reads; add offline later.
- **Risks & mitigations:** adding a nav tab makes a 7-item tab bar that could get cramped → check on a small screen, consider folding it into "More" if overloaded; this is a point to approve.

### Option B (Alternative considered): Offline-first immediately, storing customers in WatermelonDB

- **Why not chosen (first version):** the spec does say Customers works offline, but building an offline store + sync for customers is a large block of its own. Proposed to split into an offline-customers ADR later, so the first UI version ships fast and can be tested.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The screen has UI + interaction → full audit.

### 3.1. Semantics & Screen Reader
- `CustomersScreen` uses `NavHeader` as the title (`accessibilityRole="header"`), the list is a `FlatList` with each `ListRow` having `accessibilityRole="button"` + an `accessibilityLabel` joining "name, suburb, N jobs, status".
- Invite button: `accessibilityLabel="Invite <name>"`, `accessibilityHint` says it will open the share sheet.
- Search box: `accessibilityLabel="Search customers by name, phone or suburb"`; result updates announced via `accessibilityLiveRegion="polite"` (Android) / announceForAccessibility (iOS).
- `SegmentedControl` filter: `accessibilityRole="tablist"`, each tab `accessibilityState={{ selected }}`.

### 3.2. Keyboard & Navigation
- (Mobile) Focus order: title → search box → filter tabs → list → Fab. The Fab doesn't block the last item (list padding-bottom).
- Dismiss the keyboard when scrolling the list; the back button returns focus correctly.

### 3.3. Visual, Cognitive & Motor
- Colours/text follow the Design System v2 tokens (`#1A1A1A` on `#FAFAF8` in the mockup reaches AA contrast — re-check with the real tokens).
- Touch targets: each `ListRow`, the Invite button, the filter tabs, and the Fab are at least `44x44px` (the mockup already sets `min-height:44px` for the tabs and the Invite button) — prefer `48x48` for field use.
- "On the app / Not invited" status not by colour alone: always a text label + (if used) an icon.
- Respect `prefers-reduced-motion` / Reduce Motion: no list in/out animation if the user has it off.

---

## 4. Test & Verification Plan
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (add tests for the `/customers` route, especially tenancy filtering).
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand`.
- [ ] Manual testing: search, the 3 filter tabs, open detail, edit notes, the Invite button, the empty state.
- [ ] Check touch targets + VoiceOver/TalkBack reading the label of each row correctly.

---

## 5. Human Sign-off
- **Decision:** `APPROVED — Option A (online-first)`
- **Reviewer:** `Khang Vo`
- **Date approved:** `2026-11-28`
- **Notes / Attached conditions:** (1) Online-first: the `/customers` API + TanStack Query cache; leave offline-customers to a later ADR. (2) Do NOT add a 7th tab — Customers is reached from ProfileNavigator (matching "reached from Profile"), avoiding a cramped tab bar. The offline store for customers is split into a later version.
