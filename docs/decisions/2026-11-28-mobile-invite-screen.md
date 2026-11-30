# ADR-0005: Invite screen (invite customers via SMS) for the mobile app

## Metadata
- **Date created:** 2026-11-28
- **Status:** `STATUS: PENDING_HUMAN_APPROVAL` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-app`, `tradie-mate-api`
- **Related spec:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group G: Invite — "Invites a customer or another tradie… Sent by SMS or share sheet. Customer consent is recorded.")
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) B8, [ADR-0017](2026-12-01-launch-delivery-sequence.md) phase 3 (Customers)

> **Deferred to launch Phase 3 (Customers).** Per ADR-0017, review and implement this invite/SMS + customer-consent work with the Customers feature under B8 — not as a standalone pre-launch item. Re-open consent storage (`customer_invites` vs columns on `customers`) in that review.

---

## 1. Context & Problem to solve

Spec Group G requires an **Invite** screen: invite a customer (or another tradie) into the app or the payment page, sent by **SMS or share sheet**, and **record the customer's consent**. It pairs naturally with the Customers screen just built (the Invite button on each "Not invited" row).

Current state:
- **Mockup:** `docs/design/Invite.dc.html` — title "Invite customers", the explanatory line "they get a text with a link, no need to install the app", a multi-select list of customers (checkbox, avatar, "suburb · N jobs"), a **message preview** ("Hi {firstName}, it's Dave. You can see your quotes and invoices, and book me again, here: tradiemate.com.au/j/dave"), and a send button for the selected numbers.
- **SMS:** `tradie-mate-api/src/services/sms.service.ts` already has `sendSms(to, body)` via Twilio.
- **Customers API:** `/customers` was just added; the `source` column is being used temporarily for invite status.
- **Consent:** there is NO table/column recording consent for **customers** yet. Consent currently exists only for the **tradie** (`tradies.ts` legal consent). The spec requires "customer consent is recorded" → we need somewhere to store it.
- **Entry points:** ProfileNavigator (like Customers), and the Invite button on the customer row in CustomersScreen.

Constraints: Design System v2, React Native CLI, Fastify/Drizzle, per-tradie tenancy, and the **Spam Act 2003** (spec Security): record consent, marketing messages must have opt-out.

---

## 2. Proposed approach & Trade-offs

### Option A (Proposed): Invite screen with multi-select customers + send SMS via API, record consent + mark as invited

- **Technical description:**
  - **DB (new migration — to be created, DO NOT run automatically):** add a `customer_invites` table (id, tradieId, customerId, channel `SMS|SHARE`, invitedAt, consentRecordedAt, messageText) OR add an `invitedAt timestamptz` + `inviteChannel` column to `customers`. A dedicated table is proposed to keep the invite and consent history. The migration is run by a human, not within this ADR.
  - **New API** (`routes/invite/index.ts`, or folded into `/customers`):
    - `POST /customers/invite` body `{ customerIds: string[], channel: 'SMS'|'SHARE' }` → for each customer belonging to the tradie: build the message from a template, `sendSms` if channel=SMS, write `customer_invites` (invitedAt=now, consentRecordedAt=now because the customer agrees to be contacted once the tradie has their number — see risks), and return a per-customer result.
    - Every operation filters by `tradieId`. The phone number is taken from the customer record, not received from the client (anti-spoofing).
  - **RN screen** (`screens/customers/InviteScreen.tsx`): `Screen` + `NavHeader`, a list of `SelectableRow` + `Avatar` (multi-select), a **message preview** block (Section + AppText), a `Button` to send showing the selected count ("Invite 3"), a result `Banner`. The share-sheet channel uses the RN `Share` API; SMS calls `POST /customers/invite`.
    - Entry points: the "Invite" button on the customer row in CustomersScreen (opens with 1 customer pre-selected) and a general entry point from CustomersScreen.
  - After inviting, update the customer status → the Customers screen reads `customer_invites` instead of the temporary `source` heuristic (removing the placeholder from ADR-0004).
- **Advantages:** matches the spec (SMS + share + recorded consent); replaces the temporary heuristic with real data; reuses components.
- **Disadvantages / Trade-offs:** adds a DB migration (run by a human). The `tradiemate.com.au/j/<handle>` link template depends on the payment-link domain, which is not yet settled (spec Decisions) → the first version uses a temporary link, marked TODO.
- **Risks & mitigations:**
  - **Spam Act / consent:** treat "the tradie having the customer's number" as sufficient for a transactional message, but the message must have opt-out and not spam. Mitigation: the message is transactional (not marketing), add a STOP line/handle; `consentRecordedAt` records the timestamp; the consent wording needs legal review (already noted in the spec's Legal wording section).
  - **Sending wrongly/repeatedly:** block re-inviting within X hours; disable the send button while sending.

### Option B (Alternative): Share sheet only, no server-sent SMS in the first version

- **Why not chosen:** faster but drops half the spec (SMS) and doesn't centrally record consent. It could be a stepping stone if you want to avoid the migration right away — noted for you to choose.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The screen has UI + interaction → full audit.

### 3.1. Semantics & Screen Reader
- Each customer-select row: `SelectableRow` with `accessibilityRole="checkbox"`, `accessibilityState={{ checked }}`, label = "name, suburb, N jobs".
- Message-preview block: `accessibilityRole="text"`, reading the full sample content.
- Send button: dynamic label "Invite N customers"; when N=0 it is `accessibilityState={{ disabled:true }}`.
- Send result: `Banner` with `accessibilityLiveRegion="polite"` / announceForAccessibility ("Invited 3 customers").

### 3.2. Keyboard & Navigation
- (Mobile) focus order: title → select list → preview → send button. The send button sticks to the bottom without covering the last item.
- Back returns focus to CustomersScreen with the invite status updated.

### 3.3. Visual, Cognitive & Motor
- Design System v2 tokens; AA contrast (the mockup uses `#1A1A1A`/`#605E58` on a light background — check with the real tokens).
- Touch targets: each row ≥ `44x44` (the mockup sets `min-height:68px`, avatar 44), the send button ≥ 48 tall.
- Selection state not conveyed by colour alone: a tick + border change, together with `accessibilityState`.
- Respect Reduce Motion: no animation on tick/untick when it is off.

---

## 4. Test & Verification Plan
- [ ] Create the migration for `customer_invites` (a human runs `npm run db:migrate`; DO NOT run while coding).
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (add a `POST /customers/invite` test: tenancy, invite recorded, message uses the customer's number rather than the client's).
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors).
- [ ] Update ADR-0004: remove the `source` heuristic, the Customers screen reads real invite status.
- [ ] Manual testing: multi-select, correct name in preview, send, customer status changes to "On the app/Invited", share-sheet button.
- [ ] Check touch targets + the screen reader reads the checkbox correctly.

---

## 5. Human Sign-off
- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Reviewer:** `<Khang Vo>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** Three points need approval: (1) Option A (with SMS + consent migration) or B (share sheet only, no migration); (2) store consent in a dedicated `customer_invites` table or a column on `customers`; (3) accept using a temporary link for the preview until the payment-link domain is settled. No coding until approved. The consent wording still awaits legal review (the spec's Legal wording section).
