# Feature Specifications (`docs/specs/`)

This directory stores **Feature Specs** created before proceeding with architecture design, writing ADRs, or coding.

## Purpose
- Clarify the **problem, user goals, functional & non-functional requirements, edge cases, and Acceptance Criteria** before moving to a technical solution.
- Serve as the canonical **Context Grounding** source for both humans and every AI coding agent.

## Naming Conventions
```text
YYYY-MM-DD-<feature-name>.md
```
Example: `2026-11-24-invoice-reminder-flow.md`

## Usage Process
1. Create a spec file in `docs/specs/` before designing a solution for a new feature.
2. Cross-reference existing documents if relevant:
   - `docs/web_design_system_v2_spec.md` (Design System v2 for `tradie-mate-web` & `packages/ui`)
   - `docs/TradieMate — Feature Guide and Product Specification.md` (product scope and launch priorities)
   - `docs/design/` (design artboards)
3. When moving on to the architecture or UI/UX design stage, create a corresponding ADR in `docs/decisions/` based on `docs/decisions/0000-template.md` and link it to this spec file.
