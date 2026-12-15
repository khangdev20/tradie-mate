# AGENTS.md

> **Central Vendor-Agnostic Agent Constitution** — Applies to every AI coding agent (Claude Code, Cursor, Antigravity, Windsurf, Cline, Codex...) working on this repository.

---

## 1. Workspace & Tech Stack Overview

The `tradie-mate` repository is a multi-platform monorepo consisting of:
- `tradie-mate-web` — Web app (Next.js 16 + React 19 + Tailwind CSS v4 + TanStack Query + Mapbox GL). Complies with Design System v2 at `docs/web_design_system_v2_spec.md` and `docs/TradieMate_Design_System.html`.
- `tradie-mate-app` — Mobile app (React Native 0.85 + React 19 + React Navigation v7 + Zustand + WatermelonDB + i18next).
- `tradie-mate-api` — Backend API (Fastify v5 + TypeScript + Drizzle ORM + PostgreSQL 16 + Redis + BullMQ).
- `packages/ui` (`@tradiemate/ui`) & `packages/domain` (`@tradiemate/domain`) — Shared UI components/tokens library and domain types.
- `docs/specs/` — Feature Specs.
- `docs/decisions/` — Architecture decision records & Human Accessibility checks (`0000-template.md`).

---

## 2. Mandatory 3-Stage Workflow

Every agent MUST strictly follow the 3-stage workflow below for every request to develop a new feature, change architecture, or modify a UI/UX flow:

### Stage 1: Context Grounding (Read the context before proposing)
1. Before designing a solution or proposing a change, always check:
   - All relevant documents in `docs/specs/`
   - Prior decisions in `docs/decisions/` (especially files with `STATUS: APPROVED`)
   - The launch scope freeze in [ADR-0015](docs/decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (effective on approval)
   - Relevant design / system documents (`docs/web_design_system_v2_spec.md`, [`docs/TradieMate — Feature Guide and Product Specification.md`](docs/TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), `docs/design/`) if there is an impact on UI/UX or business flows.
2. Ensure the new solution is consistent with the finalized architecture decisions, design tokens, and accessibility conventions.

### Stage 2: Pre-Decision Gate (Block early coding)
1. **STOP before coding:** Before writing any line of implementation code for a new feature or a change to a UI/UX/architecture flow, the agent **MUST** create a new ADR file at:
   ```text
   docs/decisions/YYYY-MM-DD-<decision-name>.md
   ```
   based on the standard template `docs/decisions/0000-template.md`.
2. Fully analyze:
   - Context, proposed approach & technical trade-offs.
   - **Pre-Decision Human Accessibility & UX Audit** (Semantics & Screen Reader, Keyboard & Navigation, Visual/Cognitive/Motor per WCAG AA, minimum touch target `44x44px` / `48x48px`, `prefers-reduced-motion`) for every change with a user interface/interaction.
3. Set the status at the top of the file to `STATUS: PENDING_HUMAN_APPROVAL`.
4. **STOP and ask the user** (present a summary of the approach, trade-offs, the A11y points to note, and the ADR file path). **ABSOLUTELY DO NOT** modify source code until the user confirms approval.

*(The only exceptions: fixing documentation typos, or hotfixing a clear runtime bug that does not change architecture, the API contract, or a UI/UX flow — while still ensuring Accessibility is not degraded).*

### Stage 3: Implementation & Verification
1. Only after the user confirms approval:
   - Update the status in the ADR file to `STATUS: APPROVED` and fill in the **Human Sign-off** section.
   - Proceed to write code strictly within the approved scope.
2. Verify technically according to the affected workspace:
   - `tradie-mate-api`: `npm run type-check`, `npm test`
   - `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build`
   - `tradie-mate-app`: `npm run type-check`, `npm run lint`, `npm test -- --runInBand` (CI fails if there is any lint error)
3. **Real Accessibility verification on Web:** If the change has a web interface (`tradie-mate-web`) and the agent has **Playwright MCP** available, it MUST open the relevant page and call the tool to capture the **Accessibility Tree (`browser_snapshot`)** to check ARIA structure, roles, labels, heading hierarchy, and actual interaction states before reporting completion.

---

## 3. Cursor Cloud & Workspace Environment Instructions

This repo is a multi-project workspace (see `README.md`):

- `tradie-mate-api` — Fastify v5 + TypeScript backend (the runnable product in this Linux cloud environment). Scripts in `tradie-mate-api/package.json`: `dev`, `build`, `start`, `test` (vitest), `type-check`, `db:migrate`, `db:seed`, `queue:worker`. There is no `lint` script; use `npm run type-check`.
- `tradie-mate-app` — React Native 0.85 mobile app. It cannot be run on a device/simulator in this Linux VM (no iOS/Android emulator); only `npm install`, `npm run lint`, `npm test` (jest), `npm run type-check`, and the Metro bundler (`npm start`) are usable here.

### CRITICAL: never let `psql` open its pager
The agent shell runs commands under a PTY, so interactive `psql` (e.g. `psql -c "select ..."`) can launch the `less` pager and **permanently wedge the shell session** (no further commands return). Always disable the pager when using `psql`:

- Prefer: `psql -P pager=off ...` or add `-At` for script-friendly output, or
- Export once: `export PAGER=cat` (and/or `PSQL_PAGER=cat`).

If the shell ever stops returning output, this pager wedge is the most likely cause.

### Required local services (not started by the update script)
The API needs a local **PostgreSQL** and **Redis** running before it will work end to end. Start them with:

- PostgreSQL 16: `sudo pg_ctlcluster 16 main start`
- Redis: `sudo redis-server /etc/redis/redis.conf --daemonize yes`

The dev DB role/db used by `.env` is `tradiemate`/`tradiemate` on `127.0.0.1:5432` (database `tradiemate`).

### Environment variables (`tradie-mate-api/.env`)
`src/config/env.ts` does strict Zod validation at startup and the process **exits** if any required var is missing/mal-formatted, even for features you are not testing. A working dev `.env` (gitignored) is kept on the VM. Non-obvious format rules:

- `JWT_SECRET` must be >= 32 chars; `STRIPE_SECRET_KEY` must start with `sk_`; `STRIPE_WEBHOOK_SECRET` with `whsec_`; `TWILIO_FROM_NUMBER` with `+61`.
- `DIRECT_DATABASE_URL` is **required** by `env.ts` and `drizzle.config.ts` but is missing from `.env.example` — set it to the same value as `DATABASE_URL` locally.
- `FIREBASE_PRIVATE_KEY` must be a **real, parseable** PEM RSA key (firebase-admin parses it at boot). A throwaway key from `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048` works; store it with literal `\n` escapes inside double quotes.

### Running and migrating
From `tradie-mate-api`: `npm run db:migrate` then `npm run db:seed`, then `npm run dev` (listens on `:3000`, Swagger UI at `/docs`, health at `/health`). The BullMQ background worker is a separate process: `npm run queue:worker`. On start it registers two repeatable jobs: `licence-schedule` (02:00 Australia/Brisbane — document expiry reminders + licence registry re-checks) and `webhook-replay` (every 5 min — retries Twilio/Vapi calls saved to `raw_webhooks` when processing failed).

Server-side pushes go through `NotificationService.notifyTradie` (stores a `notifications` row, then FCM to all `fcm_tokens`); it never throws, so a push failure cannot fail the action that triggered it.

The seed creates a default test tradie "Dave Plumber" (`test@tradiemate.com`, authUserId `00000000-0000-0000-0000-000000000000`) plus a demo customer, jobs, and invoices. It degrades gracefully when Supabase Auth is unreachable (falls back to that mock auth user id).

### Authenticating to protected endpoints in dev
Route auth (`src/middleware/auth.middleware.ts`) verifies the bearer token via `supabaseAdmin.auth.getUser(token)`, i.e. it calls `${SUPABASE_URL}/auth/v1/user`. With placeholder Supabase creds this fails, so to exercise authenticated endpoints locally point `SUPABASE_URL` at a tiny local stub that returns the seeded user JSON (id `00000000-0000-0000-0000-000000000000`) for `/auth/v1/user`, then send any `Authorization: Bearer <token>`. (Note: the *other*, currently-unused middleware at `src/middleware/requireAuth.ts` instead supports a `mock-token...` bearer in development.)

### Entitlement `Date` bug (fixed)
`src/services/entitlement.service.ts` used to interpolate a JS `Date` into a raw `sql` fragment, which 500'd `POST /jobs` and invoice creation. It now uses drizzle's typed `gt(column, now)`; avoid raw `sql\`... ${date}\`` with `Date` values elsewhere.

### Mobile app (`tradie-mate-app`) known states
- `npm run type-check`, `npm test -- --runInBand` (jest) and `npm run lint` all pass; lint reports warnings only (inline styles, bitwise/`no-void`). CI fails on any lint **error**, so keep it at 0 errors.

### Migration metadata
`drizzle/meta/_journal.json` was malformed (missing `},` between entries) which silently broke `npm run db:migrate`; this has been fixed in the repo.

---

## Coship MCP Workflow
- Proactively use the `coship` MCP tools whenever starting a task/bug fix or finishing meaningful code changes, without waiting to be reminded each turn.
- Always identify yourself with your own real agent name (e.g. "Claude Code", "Cursor", "Codex", "Antigravity", "Gemini", "Windsurf", "GitHub Copilot") via `agentName` on MCP write calls. Never hardcode or copy another agent's name.
- Start work: call `fpm_list_tickets` or `fpm_claim_next_ticket` (or `fpm_create_ticket` if tracking new work) before editing code.
- Progress & logs: post technical notes, PR links, and debugging output with `fpm_add_comment` (`visibility: "internal"`, never leak secrets or stack traces to clients). Use `visibility: "all"` only for short client-safe summaries.
- Time & handoff: record work time with `fpm_log_time`, verify every acceptance criterion, attach proof (`fpm_upload_attachment` or presigned upload), post a `resolution` comment, and move to `in_review` via `fpm_transition_ticket`. Never move tickets to `done` unless explicitly asked.
- Blocked: release immediately with `fpm_release_ticket(status: "blocked", note: "<exact reason>")`.
