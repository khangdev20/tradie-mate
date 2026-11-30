# ADR-0015: Scope freeze and anti-over-engineering boundaries

## Metadata
- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** Process/governance. Applies to every workspace: `tradie-mate-api`, `tradie-mate-app`, `tradie-mate-web`, `tradie-mate-business/*`, `packages/*`. No runtime code changes.
- **Related spec:** [TradieMate Feature Guide and Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)

---

## 1. Context & Problem to Solve

The product spec defines a core launch around Free and Solo. The repo also contains the Business service and site builder, shared packages, and legacy feature areas. Some of that code supports approved work or has to be maintained. Launch scope needs an explicit boundary so those assets do not become a reason to expand the product.

**Proposed approach.** Cap the technical surface at the tracked baseline and the explicitly approved work in §4. Use the product spec and approved launch decisions to determine what ships. This protects approved rollouts and lets contributors maintain existing behavior, but requires checking both the inventory and prior decisions during Stage 1.

**Alternative considered.** Use the core product spec as the entire technical baseline. That would make the inventory smaller, but would reopen approved Business and identity decisions and require separate decisions about what to retire. Defer those decisions until a concrete launch or maintenance question warrants them.

**Pre-decision accessibility and UX audit.** N/A. This proposal governs scope and has no direct UI or interaction changes. The normal audit applies to subsequent UI or interaction work under [AGENTS.md](../../AGENTS.md#2-mandatory-3-stage-workflow).

---

## 2. The frozen baseline (ceiling, as of 2026-11-30)

The tracked inventory below is anchored to commit `fe94f7a1bfb37dd8142ed12ac5674855ddc1f185`. Section 4 records approved work that can change that inventory. Any further expansion requires human approval under §5. Presence in the inventory does not authorize launch, deployment, or reactivation.

### 2.1 Top-level product areas (4) and shared packages (6)
```
tradie-mate-api      tradie-mate-app      tradie-mate-web      tradie-mate-business
packages/auth  packages/contracts  packages/domain  packages/site-schema  packages/site-sections  packages/ui
```
Apply B1 to new workspaces and shared packages.

### 2.2 Business components (5)
```
api   db   panel   sites   worker
```
Apply B1 to new Business components.

### 2.3 External services and providers
```
Stripe   Twilio   Firebase   Cloudflare R2   AWS Textract   Redis   Xero
Google Maps   Mapbox   Google Sign-In   Apple Sign-In   Neon   OpenAI   Vapi
```
Freeze the listed providers for their existing or explicitly approved uses. The product spec covers Google and Apple sign-in, and [ADR-0009](2026-11-29-business-init.md) approves Neon for Core and Business. A new provider, managed service, or external API integration requires scope approval. An SDK triggers this rule when it introduces such a dependency. Local libraries, development tools, and compatible SDK updates follow the normal workflow.

### 2.4 Core route groups (25 tracked directories)
```
admin analytics auth billing customers devices documents earnings enterprise integrations
internal invoices jobs maps marketplace notifications onboarding payments public reviews
supplies sync tradies voice-agent webhooks
```
Count immediate directories under `tradie-mate-api/src/routes` at the baseline commit, including directories for disabled routes. New endpoints within an active group can serve in-scope work under the normal workflow. The watch list in §4 still applies.

### 2.5 Database tables

- Core has 59 logical table entries in `tradie-mate-api/drizzle/meta/0008_snapshot.json` at the baseline commit. The approved C1 checkpoint table is covered separately in §4.
- Business has 17 logical table entries in `tradie-mate-business/db/drizzle/meta/0001_snapshot.json` at the baseline commit.

Count keys in each snapshot's `tables` object. Physical child partitions of an existing partitioned table are excluded from this count. New logical tables need scope approval unless already approved under §4. Add columns to existing tables only when they support in-scope or explicitly approved work.

---

## 3. Boundary rules (how to stay inside the ceiling)

| # | Rule | Means |
|---|------|-------|
| B1 | Cap workspaces, packages, and Business components | Use the inventory in §§2.1–2.2. |
| B2 | Cap external integrations | Use the providers in §2.3 for their existing or approved uses. A new integration needs scope approval and a cost estimate. |
| B3 | Cap route groups and logical DB tables | Use existing groups and tables for in-scope changes. Apply §4 to already approved commitments. |
| B4 | Build for Free and Solo launch features | Keep Team and other coming-soon features out of launch work. Section 4 covers already approved work. |
| B5 | Add schema only for a concrete, in-scope need | A launch feature, approved rollout, or maintenance fix can justify schema work. B3 still governs new tables. |
| B6 | Solo is the only paid core tier at launch | Solo is $19/month at the founding price and $29/month at the standard price. Free includes up to 30 jobs/month. No new tiers, per-seat billing, or enterprise plans. The website add-on remains separate under §4. |
| B7 | TradieMate never holds customer funds and takes 0% of customer payments | Keep direct Stripe Connect payments to the tradie. No escrow, payment splits, or marketplace commission. |
| B8 | Finish launch priorities before opening a new feature area | Prioritize Quotes, Tax report, Expenses, and Customers. Opening another feature area before these are complete requires explicit scope approval. |

---

## 4. Approved work and frozen areas

Approved work may proceed within its signed-off scope. Frozen areas can receive security, accessibility, reliability, and build fixes needed to preserve or restore existing behavior. The usual review applies, including §5 if a fix would expand the technical surface. Defer broader keep-or-cut decisions until a launch or maintenance need warrants them.

| Area | Existing decision or inventory | Boundary |
|------|-------|----------|
| Business service, website add-on, panel, and Puck site builder | [ADR-0006](2026-11-28-business-website-service-architecture.md) approves the separate paid website add-on. [ADR-0009](2026-11-29-business-init.md) approves the initial Business scope. | Finish previously approved work and maintain the existing surface. Freeze new blocks and panel pages outside that scope. Decide separately whether and when the add-on ships alongside the core app. |
| Organisations, profiles, and sessions | [ADR-0013](2026-11-30-auth-step-2-session-profiles.md) approves session-profile resolution. [ADR-0014](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md) approves personal-org and profile provisioning, legacy membership compatibility, and the C1 migration checkpoint table. | Proceed within those decisions. Keep new Team features, Team UI, and per-seat billing frozen. |
| `enterprise`, `voice-agent`, and `supplies` routes | Tracked route groups outside the core launch feature set. | Maintain existing behavior as needed. Any new endpoint or launch activation needs scope approval. |
| Marketplace and escrow | [ADR-0003](2026-11-28-marketplace-escrow-vs-no-platform-cut.md) approves removing Marketplace and escrow from live flows and retaining historical data. | Carry out the approved removal where needed. Keep the route and navigation entry points out of live flows and preserve historical tables and migrations. |
| Design artboards | Design references. | Implement screens only for in-scope or explicitly approved work. |

---

## 5. When scope approval is required

Before writing code, stop and obtain human approval through an ADR for any of the following changes. The approvals in §4 continue to cover the work they already authorize.

1. Add a workspace, shared package, or Business component (B1).
2. Introduce an external dependency covered by §2.3 (B2).
3. Add a Core route group or a logical table in either database (B3).
4. Build a coming-soon or out-of-plan feature, widen a frozen area, or open a new feature area before the named launch priorities are complete (B4, B6, B8).
5. Change who holds customer funds, how funds are split, or whether TradieMate takes a share (B7).

Use one ADR for both the scope decision and the normal Stage 2 review in [AGENTS.md](../../AGENTS.md#2-mandatory-3-stage-workflow). Explain the boundary being changed, the reason, the smallest in-scope option considered, and the trade-offs. Section 4 commitments can proceed under their existing approvals. Other in-scope changes follow the normal workflow and its existing exceptions.

---

## 6. Verification Plan
- [x] Reproduce the §2 inventory from the pinned commit. At sign-off, review changes since that commit and record which approved changes are included.
- [x] Verify the provider list against current integrations and approved decisions. Confirm each provider's permitted use.
- [x] Confirm §4 preserves signed-off identity and Business work and the approved Marketplace removal.
- [x] After approval, link this ADR from Stage 1 in `AGENTS.md`, recording that the freeze takes effect on approval.
- [x] Verify that the change introducing this ADR is documentation-only.

---

## 7. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `khangdev20`
- **Date:** `2026-12-01`
- **Notes / conditions:** Approved together with ADR-0017 Phase 0. Provider inventory and §4 boundaries confirmed. Website add-on launch timing remains open. Stage 1 link added in `AGENTS.md`.
