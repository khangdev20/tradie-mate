# Architecture & Accessibility Decision Records (`docs/decisions/`)

This directory stores records of architecture decisions, technical design, and user accessibility audits (**ADR + Human Accessibility Audit**).

## Purpose
- Apply the **Pre-Decision Gate**: Prevent an agent or developer from writing code hastily before there is agreement on the architecture, trade-offs, and accessibility (A11y) experience.
- Preserve the decision history so that later work sessions stay consistent with the system context.

## Naming Conventions
- Standard template: [`0000-template.md`](./0000-template.md)
- Decision files:
  ```text
  YYYY-MM-DD-<decision-name>.md
  ```
  Example: `2026-11-24-accessible-job-filter-drawer.md`

## Status Lifecycle (`STATUS`)
- `STATUS: PENDING_HUMAN_APPROVAL` — A newly created proposal; **you must stop and wait for human approval**, and absolutely no implementation code may be written yet.
- `STATUS: APPROVED` — Confirmed and approved by the user; only then may the agent implement code and verify it.
- `STATUS: REJECTED` — The option was rejected or superseded by another decision (kept for historical reference).

Superseded or rejected decisions move to `docs/decisions/archive/` (history only, do not follow). Active and approved decisions stay in this folder.

## Index — decisions added 2026-12-01 / 2026-12-02
- [ADR-0031 · Complete missing mobile app screens from approved boards (mock data)](./2026-12-01-app-screen-completion-mock.md)
- [ADR-0020 · Complete the mobile sign-in flow](./2026-12-01-mobile-sign-in-flow-completion.md)
- [ADR-0032 · Sync mobile bottom tab bar to the design system](./2026-12-01-mobile-tab-bar-design-parity.md)
- [ADR-0019 · Wire the 12 design template packs into the Puck editor](./2026-12-01-puck-editor-template-packs.md)
- [ADR-0018 · Import the 12 website template packs as site-schema presets](./2026-12-01-site-template-presets-import.md)
- [ADR-0019 · Rebuild the web sign-in page on the shared design system](./2026-12-01-web-sign-in-design-system.md)
- [ADR-0035 · Business Panel API — facade gateway and Native launch routes](./2026-12-02-business-panel-api.md)
- [ADR-0036 · Internal API v2 — scoped reads and writes for the Business Panel](./2026-12-02-internal-api-v2.md)
- [ADR-0037 · Panel Facade routes in scope (phases 2 and 3)](./2026-12-02-panel-facade-routes-in-scope.md)
- [ADR-0033 · Sync the business panel prototype to the OS-style Site* boards](./2026-12-02-panel-os-design-board-sync.md)
- [ADR-0034 · Extract the mobile design system into `packages/ui-native` (Phases 1–2)](./2026-12-02-ui-native-package-extraction.md)
- [ADR-0038 · Migrate tradie-mate-app to `@tradiemate/ui-native` directly (Phase 4a–4c)](./2026-12-02-ui-native-phase-4-screen-migration.md)

## Index — decisions added 2026-12-04 / 2026-12-05
- [ADR-0040 · Enforce tenant isolation and activate the payment ledger](./2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md)
- [ADR-0041 · Complete organisation tenancy and harden storefront synchronisation](./2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md)
- [ADR-0042 · Close the Business Panel API gaps and fix the wired screens](./2026-12-05-panel-api-gaps-v2.md)
- [ADR-0043 · Wire the Business Panel editor to the sites API](./2026-12-05-panel-editor-wiring.md)
- [ADR-0044 · Pricing SSoT, REST contract unification, and partner foundation](./2026-12-05-phase-3-pricing-contracts-partner-foundation.md)
- [ADR-0046 · CI database safety guards (migrate, immutability, loopback, fixtures)](./2026-12-05-ci-database-safety-guards.md)
- [ADR-0047 · B8 launch Slices 1–2 — trust fixes, expenses, and tax report](./2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md)

## Index — decisions added 2026-12-13
- [ADR-0055 · Complete customer live tracking (commute → public track page)](./2026-12-13-customer-live-tracking-completion.md)
- [ADR-0056 · Wire the web tradie sign-up wizard (`/join`) to Core](./2026-12-13-web-tradie-join-wiring.md)

Superseded: [FullCalendar schedule (Option A)](./archive/2026-11-30-business-panel-schedule-fullcalendar.md) → replaced by [first-party schedule calendar](./2026-11-30-business-panel-first-party-schedule-calendar.md).
