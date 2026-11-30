# ADR-0017: Delivery sequence to launch: stabilise, verify auth, make payments safe, then ship the launch priorities

## Metadata

- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** Process and ordering. Applies to `tradie-mate-api`, `tradie-mate-app`, `tradie-mate-web`, `tradie-mate-business/*`, `packages/*` and `docs/`. This ADR changes no runtime code by itself.
- **Related spec:** [Database schema review](../specs/2026-11-29-database-schema-review.md), [Auth flow](../specs/2026-11-30-auth-flow.md)
- **Related decisions:** [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (this ADR depends on it), [ADR-0012](2026-11-30-auth-step-1-hardening.md), [ADR-0013](2026-11-30-auth-step-2-session-profiles.md), [ADR-0014](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md), [ADR-0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [ADR-0003](2026-11-28-marketplace-escrow-vs-no-platform-cut.md)

---

## 1. Context & Problem to Solve

Status on 2026-12-01, checked against the repository:

- **Merged:** schema alignment for both databases (ADR-0010/0011, PR #21) and the dashboard move to the Business panel (PR #22).
- **Written but uncommitted:** 278 working-tree changes on the branch `docs/scope-freeze-boundaries`. They mix several unrelated pieces of work:
  - C1 backfill (`0009`) and the active session profile (`0010`).
  - Auth steps 1 to 3 (ADR-0012, 0013, 0016).
  - Panel UI work (header, Schedule calendar, visual hierarchy).
  - The move of `design/` to `docs/design/` (all 120 files present).
  - The deletion of the former phase implementation roadmap under docs (39 files).
- **Checks:** `tsc --noEmit` has 0 errors in `tradie-mate-api`, Business `api`, `db`, `panel` and `tradie-mate-web`. Tests have not been run since these changes.
- **Broken references:** `AGENTS.md`, `CLAUDE.md` and `docs/specs/README.md` still pointed agents at that deleted roadmap folder.
- **Pending decisions:** ADR-0015 (scope freeze) and ADR-0005 (invite customers by SMS, pending since 2026-11-28).
- **Money goes to the wrong place:** `stripe.service.ts` creates PaymentIntents with no connected account, so a customer payment would land in TradieMate's Stripe account. This contradicts ADR-0003 and ADR-0015 B7.
- **A doc contradicts B7:** the schema review previously described a platform cut on customer charges. B7 says TradieMate takes 0% of customer payments.

Without an agreed order, launch-critical safety work (payments, customer links, account deletion) competes with feature work and with post-launch Team features. The working tree also keeps growing on a branch whose name says docs.

---

## 2. Proposed Option & Trade-offs

### Option A (proposed): five phases in a fixed order, each with an exit gate

A phase starts only when the previous phase's gate is met. Inside a phase, items may run in parallel. Every item that changes code still needs its own approved ADR before code (AGENTS.md); this ADR only fixes the order.

| Phase | Work | Needs a new ADR | Exit gate |
|---|---|---|---|
| **0. Stabilise the repo** | 1. Approve or reject ADR-0015; this ADR assumes it is approved. 2. Move ADR-0005 (invite customers by SMS) into phase 3 with Customers, where it belongs under B8; review it there, including where customer consent is stored. 3. Run `npm test` in all five workspaces. 4. Split the working tree into three PRs, merged in this order: (a) `design/` to `docs/design/`, docs clean-up, ADR-0015; (b) C1 and auth steps 1 to 3; (c) Panel UI. 5. Replace deleted roadmap references with the Feature Guide. 6. Correct the fee wording in the schema review to match B7 | No (documentation and already-approved code) | The working tree is clean; the three PRs are merged; tests pass; no file links to a missing path |
| **1. Verify auth on staging** | Deploy the PR (b) changes to staging. Run the C1 backfill on a copy of production first, then on staging. Check the acceptance criteria of auth steps 1 to 3 by hand | No | A new phone sign-up has one org and one owner profile. Web sign-in lands in the panel on the right org. With core stopped, the Business API answers 401. A sixth OTP send in an hour gets `RATE_LIMITED`. The backfill row counts match the ADR-0014 checks |
| **2. Safety before launch** | 2a. **Payments:** direct charges on the tradie's connected account; no application fee; `payment_attempts`, `payment_ledger`, provider-neutral adapter, idempotency, webhook unique key, nightly reconcile. 2b. **Auth step 6:** hashed `customer_link_tokens` for track, pay, quote and review links; Turnstile and rate limits on site forms. 2c. **Part of auth step 5:** step-up, sign out everywhere, in-app account deletion with the ordered clean-up | Yes: one each for 2a, 2b, 2c | A test payment lands in a test connected account, never the platform account. A replayed webhook or a double tap creates no second ledger row. An old plain tracking token stops working. Account deletion works inside the app and leaves other orgs' records with "Former team member" |
| **3. Launch priorities (B8)** | Quotes, then Expenses, then Customers (with the customer SMS invite from ADR-0005), then Tax report, using the tables created in migration `0008`. Each feature backfills `org_id` (C2) for the core tables it reads, in its own PR, not one big C2 | Yes: one per feature | Each feature meets its own ADR's acceptance criteria on staging. No query in a shipped feature filters by `tradie_id` alone |
| **4. After launch** | Auth step 4 (invites, profile switcher), method linking with proof (rest of auth step 5), crew insights, multi-person orgs, a full C2 for the remaining tables | Yes, each, plus scope approval under ADR-0015 §5 | Not part of launch |

**Rules for every PR in phases 0 to 3**

- One concern per PR, and at most one migration per PR.
- Order: ADR approved, then code and tests, then staging check, then merge.
- New migrations pass `scripts/check-migration-safety.mjs` (ADR-0011 D2).
- Work is done on a branch named for its concern, never on a docs branch.

**Advantages**

- Removes the largest launch risk first: customer money in the platform account.
- Keeps the working tree small and reviewable.
- Respects ADR-0015: Team features stay out of launch, and the profile and org model already in place means no rework later.

**Disadvantages / trade-offs**

- Launch features (phase 3) start only after payments and link safety are done. That delays visible features by the length of phase 2.
- Backfilling C2 feature by feature leaves some core tables keyed only by `tradie_id` at launch. This is acceptable for Free and Solo, where one tradie has one org.

**Risks & mitigation**

| Risk | Mitigation |
|---|---|
| Splitting 278 changes into three PRs breaks a build in between | Merge in the stated order, run type-check and tests after each merge |
| The C1 backfill misbehaves on real data | Run it on a copy of production first and compare the counts ADR-0014 defines |
| Phase 2 grows into a payments rewrite | Phase 2a stays inside the tables and rules already written in the schema review; anything beyond needs its own ADR |
| Phase 3 features need tables outside the ADR-0015 baseline | Stop and request scope approval under ADR-0015 §5 |

### Option B (alternative considered): ship the launch features first, then safety work

- **Why not chosen:** the payment bug sends customer money to the platform account. Every invoice feature built before the fix makes that bug more expensive to correct. It would also breach B7 at launch.

### Option C (alternative considered): finish all six auth steps before anything else

- **Why not chosen:** steps 4 and part of 5 serve Team features, which ADR-0015 keeps out of launch (B4). Doing them first delays the B8 priorities with no launch benefit.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Process only.` This ADR sets an order of work and changes no screen or interaction. Each phase's own ADR carries the accessibility audit for its UI work.

---

## 4. Verification Plan

- [ ] After phase 0: `git status` is clean on the main branch; PRs (a), (b), (c) are merged in order; `npm test` passes in all five workspaces.
- [x] Guidance files no longer point agents at the deleted phase roadmap (`AGENTS.md`, `docs/specs/README.md` updated to the Feature Guide / `docs/design/`).
- [x] The schema review no longer describes a platform cut on customer charges (aligned with B7).
- [ ] Each phase's exit gate is recorded with a date in the PR that closes the phase.
- [ ] Every code change in phases 2 and 3 links to its own approved ADR.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** `khangdev20`
- **Date:** `2026-12-01`
- **Notes / conditions:** Confirmed:
  1. ADR-0015 approved first.
  2. ADR-0005 (invite customers by SMS) reviewed in phase 3 together with Customers.
  3. Payments (phase 2a) come before the launch features (phase 3).
