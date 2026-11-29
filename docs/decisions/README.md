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
