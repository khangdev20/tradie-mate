# ADR-0003: Remove the Marketplace escrow to match the decision "TradieMate holds no funds and takes no percentage"

## Metadata
- **Date created:** 2026-11-28
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api`, `tradie-mate-web`, `tradie-mate-app`
- **Related spec:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group D: Payments; the Decisions table, "Platform cut" row)

---

## 1. Context & Problem to solve

The product spec settles two things about money flow:

- **"TradieMate does not hold funds."** The customer pays the tradie directly via Stripe (Connect), and the money lands in the tradie's bank account.
- **"Platform cut: TradieMate takes no cut of payments. Revenue comes only from the subscription."**

But the current code has a **Marketplace with escrow** feature that directly contradicts this:

- API: `tradie-mate-api/src/routes/marketplace/index.ts` applies `PLATFORM_FEE_PERCENT`; the schema `src/db/schema/marketplace.ts` (table `marketplaceBookings`, `quotedAmountCents`...).
- Web: `tradie-mate-web/src/app/marketplace/page.tsx` and `src/screens/MarketplacePage.tsx` promote "escrow-protected payments", "Payment is held in escrow and only released when the job is done", "Book with escrow".
- App: `tradie-mate-app/src/screens/supplies/`, the corresponding marketplace screens (to be reviewed further during implementation).

Escrow means the platform **holds funds** and usually **takes a fee** — the exact opposite of the spec's model. This is an architectural + legal contradiction (holding funds on someone else's behalf in Australia may trigger AFSL/PSP rules), not a wording fix.

Constraints: follow the Fastify/Drizzle API architecture, Stripe Connect (payout direct to the tradie), and the 3-stage workflow in `AGENTS.md`.

---

## 2. Proposed approach & Trade-offs

### Option A (Proposed): Remove Marketplace + escrow from the launch scope

- **Technical description:**
  - API: stop mounting the `/marketplace` route in `src/app.ts`; mark the `marketplace` schema + service as deprecated, don't delete data (keep the old migration, add no new table). Remove `PLATFORM_FEE_PERCENT` from the payment flow.
  - Web: remove the `src/app/marketplace/page.tsx` route and `MarketplacePage.tsx` from public navigation, or move the content into "Find a tradie" (pure search, no escrow) per Group E.
  - App: remove the marketplace/booking-escrow entry points from navigation.
  - Keep the Stripe Connect direct payout to the tradie (already matching the spec).
- **Advantages:** matches the spec and the revenue model (subscription only); avoids the legal risk of holding funds; reduces the maintenance surface.
- **Disadvantages / Trade-offs:** loses the marketplace feature that was already coded; if we later want a real marketplace we'll have to restore it.
- **Risks & mitigations:** there may be other places referencing marketplace → check with a repo-wide grep before removing; don't delete the DB table to avoid data loss, only stop exposing it.

### Option B (Alternative considered): Keep Marketplace but drop escrow + drop the platform fee

- **Why not chosen:** Marketplace isn't in spec Groups A–H; keeping an out-of-spec feature just to "half-fix it" bloats the launch scope. If you want marketplace as a product direction, update the spec first and do a separate ADR.

### Option C: Update the spec to allow escrow (code as the source of truth)

- **Why not chosen (for you to consider):** this is a major business + legal choice (holding funds for others). Only choose it if you deliberately want to change the revenue model; it needs Australian legal advice.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The main change is **removing surface** (routes, navigation entry points), not adding new UI.

- **3.1 Semantics & Screen Reader:** Remove the marketplace link from the nav → check there are no dangling (dead) links for the screen reader; update the `<nav>` landmark if the item count changes.
- **3.2 Keyboard & Navigation:** After removal, check that the Tab order in the nav stays continuous, with no focus pointing at a hidden element.
- **3.3 Visual, Cognitive & Motor:** No new interactive elements added. If it becomes "Find a tradie", that part will need its own a11y audit in the Find ADR (P2).

---

## 4. Test & Verification Plan
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` after removing the route + fee.
- [ ] `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build`.
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint`.
- [ ] Repo-wide grep confirming no remaining references to `marketplace`/`escrow`/`PLATFORM_FEE_PERCENT` in any live flow.
- [ ] *(If touching web and Playwright MCP is available)* `browser_snapshot` the home page to verify the nav after removal.

---

## 5. Human Sign-off
- **Decision:** `APPROVED — Option A (remove Marketplace + escrow)`
- **Reviewer:** `Khang Vo`
- **Date approved:** `2026-11-28`
- **Notes / Attached conditions:** Remove marketplace/escrow + `PLATFORM_FEE_PERCENT` from the live flow. Don't delete the DB table/old migration, only stop exposing the route and the navigation entry points. Keep the Stripe Connect direct payout to the tradie.
