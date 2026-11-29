# TradieMate: moving the repo to the core + business structure

Nov 28, 2026 · @Khang Vo

Source doc: https://claude.ai/artifact/PuiXpjwNKN62jWkCTgKCeU · Spec: `docs/specs/2026-11-28-business-website-and-panel.md` · ADR: `docs/decisions/2026-11-28-business-website-service-architecture.md`

## Summary

The repo can reach the agreed structure in seven steps without a rewrite, because the core already has Better Auth, a BullMQ worker, a webhook inbox, entitlements and a team table. What is missing is an organisation layer, versioned entitlements with an outbox, the shared packages, and the `tradie-mate-business/` folder itself.

- **Where it is now.** One npm workspace with `tradie-mate-api`, `tradie-mate-web` and two packages (`domain`, `ui`). The mobile app sits outside the workspace. Entitlements are worked out per tradie on every request. Teams exist as `tradie_groups` but nothing else uses them.
- **Where it goes.** Core API stays the source of truth for people, organisations, roles, money and documents. A new `tradie-mate-business/` folder holds the panel, published sites and a worker, with their own database and deploys. Both sides share only libraries in `packages/`, and talk through an internal API and signed webhooks.
- **Order.** Clean up first, then tooling, then the core changes, then the shared packages, then web and app, and only then the `tradie-mate-business/` service. Steps 1 to 6 change no behaviour for current users.

Nothing here starts until ADR-0006 is approved, as `AGENTS.md` requires. Specs: `docs/specs/2026-11-28-business-website-and-panel.md`.

## Current state

Checked against the working copy on 28 Nov 2026, including changes not yet committed.

| Area | What is there now | Gap to the target |
| --- | --- | --- |
| Workspace | Root `package.json` workspaces: `packages/*`, `tradie-mate-api`, `tradie-mate-web`. `tradie-mate-app` has its own install. | No `tradie-mate-business/*`. No shared TypeScript base config. |
| Shared packages | `@tradiemate/domain` (entitlement keys, GST, money) and `@tradiemate/ui` (web design system). Both build to `dist/`. | No `contracts`, `site-schema`, `site-sections` or `auth`. |
| Sign-in | Better Auth in `tradie-mate-api/src/config/auth.ts` with email and password, Google, Apple, phone OTP and bearer tokens. Supabase exit in progress (`docs/migration/supabase-exit-plan.md`), not committed. | No way yet for another service to check a session. |
| Entitlements | Per tradie: `tradie_subscriptions`, `plan_entitlements`, `entitlement_overrides`, `usage_counters`. `EntitlementService` merges them on every request. | Not per organisation. No stored snapshot, no `version`. No keys for `site`, `customDomain` or seats. |
| Teams | `tradie_groups`, `tradie_group_members` (roles OWNER, ADMIN, MEMBER) and `group_invitations` (phone or email, token, expiry). | Roles differ from Owner, Manager, Tradie. Jobs, customers and invoices belong to a tradie, not to a group. No join codes. |
| Enterprise | `enterprise_clients` with API keys dispatching `enterprise_jobs` to tradies. | Overlaps with the Business plan idea. Needs a decision (Risks). |
| Background work | BullMQ worker on Redis (`src/queues/worker.ts`): OCR, Xero sync, licence checks, webhook replay. `webhook_inbox` and replay services exist. | No outbox for events going out to another service. |
| Public profile | API `routes/public`, web page `src/app/p/[slug]/page.tsx`. | Sections are written inline in the page, not shared. |
| Web routes | Landing, `book`, `guide`, `home`, `join`, `offer`, `pay`, `track`, `welcome`, `enterprise`, `marketplace`, `design`. | `marketplace` conflicts with ADR-0003 (no escrow). |
| Lint | ESLint in `tradie-mate-web` and `tradie-mate-app` only. | No rule stopping one app importing another. |
| CI | `.github/workflows/ci.yml`: API (Postgres + Redis, build, type-check, tests), mobile, web. Runs everything on every push. | No path filters, no deploy jobs, no `business` jobs. |
| Docs | `AGENTS.md` and `docs/TradieMate_GTM_Phases.md` still mention Supabase. Design and spec files synced today are not committed. | Needs clean-up before new work. |

## Target structure

Existing folders keep their names, so no import paths or deploy settings break; everything new is added beside them.

```text
tradie-mate/
  package.json            workspaces: packages/*, tradie-mate-api, tradie-mate-web, tradie-mate-business/*
  tsconfig.base.json      NEW: shared compiler settings
  eslint.config.mjs       NEW: root rules, including import boundaries
  tradie-mate-api/        Core API. Adds organisations, entitlement snapshots, outbox, /internal routes
  tradie-mate-web/        Landing, free profile, customer pages. Profile moves onto shared sections
  tradie-mate-app/        Mobile app. Adds "Your website" and later crew screens
  tradie-mate-business/               NEW: website service, own database and deploys
    panel/                Next.js panel and editor
    sites/                Astro published sites
    worker/               Webhook receiver, DNS and certificate checks, roll-ups
    db/                   Drizzle schema and migrations, own DATABASE_URL
  packages/
    domain/               Existing. Adds organisation roles and new entitlement keys
    ui/                   Existing web design system
    contracts/            NEW: event types, HMAC signing, internal API client
    site-schema/          NEW: zod schema for site JSON and sections
    site-sections/        NEW: React section components, no client JS
    auth/                 NEW: session check for the website service
```

| Moves or changes | From | To |
| --- | --- | --- |
| Profile section markup | `tradie-mate-web/src/app/p/[slug]/page.tsx` | `packages/site-sections` |
| Profile data shape | Inline types in `routes/public` and the web page | `packages/site-schema` (default site built from the profile) |
| Entitlement keys and defaults | `packages/domain/src/entitlements.ts` and `DEFAULT_ENTITLEMENTS` in `entitlement.service.ts` | One list in `packages/domain`, used by both |
| Team roles | `team_role` enum OWNER, ADMIN, MEMBER | `org_role` OWNER, MANAGER, TRADIE |
| HMAC signing | Inline in webhook handlers | `packages/contracts` |

The mobile app stays outside the npm workspace, as now. It can use `packages/domain` and `packages/contracts` through a path alias if needed.

## Steps

After clean-up and tooling, the core changes and the shared packages can go side by side; the business service starts only when both are done.

![Order of work: 7 steps, 2 lanes](images/2026-11-28-restructure-steps.png)

1. **Clean-up.** Finish the Supabase exit, carry out ADR-0003, commit design and docs. Details in Clean-up below.
2. **Tooling.** Root TypeScript and ESLint configs with import boundaries, `tradie-mate-business/*` in workspaces, CI split by path. Details in Tooling below.
3. **Organisations.** Personal organisation for every tradie, roles Owner, Manager, Tradie, `org_id` on jobs, customers, invoices, quotes and subscriptions.
4. **Entitlement snapshot.** `org_entitlements` with `version`, written when Stripe, overrides or plans change. New keys for the website and seats.
5. **Outbox and internal API.** `outbox` table, `outbox-dispatch` job in the existing worker, `/internal` routes with service token and HMAC.
6. **Shared packages and free profile.** The four new packages, then the free profile page rebuilt on them with no visible change.
7. **Business scaffold.** `tradie-mate-business/panel`, `tradie-mate-business/sites`, `tradie-mate-business/worker` and `tradie-mate-business/db` with their own database, receiving `entitlements.changed` from the core. From here the spec's phase 1 (website add-on) starts.

Each step is one pull request, or a short series, with its own ADR when it touches UI. Steps 3 and 4 need a backfill on production data, so they ship behind a migration check.

## Core API changes

The core gets four additions, each behind its own migration, and every current tradie keeps working because each one becomes an organisation of one.

**1. Organisations**

- Turn `tradie_groups` into `organisations` and `tradie_group_members` into `org_members`. Keep the old table names as views for one release if any code still reads them.
- New `org_role` enum: OWNER, MANAGER, TRADIE. Map ADMIN to MANAGER and MEMBER to TRADIE.
- Migration: every tradie without a group gets a personal organisation where they are OWNER. Existing groups keep their members.
- Add `org_id` to `jobs`, `customers`, `invoices`, `quotes` and `tradie_subscriptions`, filled from the owner's personal organisation. Keep `tradie_id` as "who did the work".
- `group_invitations` gets `role` and becomes `org_invitations`. Add `org_join_codes` (code, expires in 24 hours, created by) and `org_join_requests` (person, status) for the backup flow.
- A tradie can belong to more than one organisation. The active one travels as a request header or session field.

**2. Entitlement snapshot with version**

- New table `org_entitlements`: `org_id`, `flags` (jsonb), `version` (integer), `updated_at`.
- `EntitlementService` keeps its merge logic (plan, overrides, grace period) but writes the result into the snapshot whenever an input changes: Stripe webhook, override added or expired, plan edited. Reads use the snapshot.
- New keys in `packages/domain`: `siteEnabled`, `customDomainEnabled`, `crewSeats`. `teamMembersLimit` is renamed to `crewSeats`.
- Usage counters stay per tradie for now; they are not shared with the website service.

**3. Outbox**

- New table `outbox`: `id`, `type`, `org_id`, `payload`, `version`, `created_at`, `sent_at`, `attempts`, `last_error`.
- Any write that changes entitlements, documents, members or reviews inserts its event in the same transaction.
- New BullMQ job `outbox-dispatch` in the existing worker: picks unsent rows in order, signs with `packages/contracts`, posts to `BUSINESS_WEBHOOK_URL`, retries with backoff, marks `sent_at`.
- First event types: `entitlements.changed`, `document.checked`, `document.expired`, `member.added`, `member.removed`, `review.added`, `account.deleted`.

**4. Internal API**

- New route group `routes/internal`, not listed in public Swagger, accepting only a service token and an HMAC signature.
- `GET /internal/orgs/:id/entitlements` returns `flags` and `version`.
- `POST /internal/reconcile` takes a list of `org_id` and `version` and returns the ones that differ.
- `GET /internal/orgs/:id/profile` returns what a site is filled from: business, trade, area, hours, rates, checked documents, photos, reviews.
- `POST /internal/orgs/:id/enquiries/:enquiryId/accept` creates the customer and job when the panel accepts an enquiry.

The panel's Customers, Schedule and Payments screens call the core's existing routes with the person's session, not the internal API.

## Shared packages

Four new packages follow the pattern of `@tradiemate/domain`: private, built with `tsc` to `dist/`, no runtime state, and no import from any app.

| Package | Holds | Used by | First version |
| --- | --- | --- | --- |
| `@tradiemate/contracts` | zod schemas for every outbox event and internal API body, `signPayload` and `verifySignature` (HMAC SHA-256 with timestamp), a typed client for `/internal` routes | core API, business worker, business panel | `entitlements.changed` and the entitlement route only |
| `@tradiemate/site-schema` | zod schema for site JSON: theme, list of sections, each section's settings. `buildDefaultSite(profile)` makes the free profile's site | core API (profile route), web, business panel, business sites | Sections that the free profile shows today |
| `@tradiemate/site-sections` | One React component per section, server-rendered with no client JS, styled with tokens from `@tradiemate/ui` | web (free profile), business sites, business panel preview | Header, Hero, Licences and insurance, Recent work, Reviews, Book and pay, Contact and area |
| `@tradiemate/auth` | `getSession(request)` for the website service: verifies the Better Auth session and returns user, active `org_id` and role | business panel, business sites (owner preview only) | Option chosen in ADR-0006 open questions |

`@tradiemate/domain` also gains the organisation role type and the new entitlement keys, so the core and the website service read one list.

## Web and app changes

Customers should see no difference: the free profile looks the same, it is just drawn by the shared sections.

**tradie-mate-web**

- `src/app/p/[slug]/page.tsx` renders `buildDefaultSite(profile)` with `@tradiemate/site-sections`. Visual check against the current page before merging.
- `marketplace` route and screens removed under ADR-0003.
- The landing page gets a short section on the website add-on only once prices are set.

**tradie-mate-app**

- Account gets the "Your website" row shown in the design (`SiteIntro`). It opens the panel in the browser, signed in.
- The rest of the business flows stay in the panel at first. Crew screens on the phone (accept invite, join with a code, waiting for documents) come with phase 3 of the spec.
- Requests carry the active `org_id` once organisations exist. For a solo tradie this is their personal organisation, set automatically.

## Tooling

The tooling step makes the boundaries automatic, so nobody has to remember them.

- **Workspaces.** Add `tradie-mate-business/*` to the root `workspaces`. Add scripts `dev:business`, `build:packages` (builds every package in order) and `build:business`.
- **TypeScript.** New `tsconfig.base.json` at the root with the shared strict settings. Each workspace extends it. Packages use project references so a change in `packages/domain` rebuilds its users.
- **Lint boundaries (the existing web and app configs extend these).** New root `eslint.config.mjs` with `no-restricted-imports`:
  - `tradie-mate-business/**` may not import `tradie-mate-api/**`, `tradie-mate-web/**` or `tradie-mate-app/**`.
  - `tradie-mate-*/**` may not import `tradie-mate-business/**`.
  - `packages/**` may not import any app.
- **CI.** Split `ci.yml` into jobs that run by path with `dorny/paths-filter`: core API on `tradie-mate-api/**`, web on `tradie-mate-web/**`, mobile on `tradie-mate-app/**`, business on `tradie-mate-business/**`. A change in `packages/**` runs every job that uses that package. Add `npm run build:packages` before the other builds.
- **Deploys.** One deploy job per deployable: core API, core worker, web, business panel, business sites, business worker. Each runs only when its CI job ran and passed on `main`.
- **Environment.** New variables: `BUSINESS_WEBHOOK_URL`, `BUSINESS_WEBHOOK_SECRET`, `INTERNAL_SERVICE_TOKEN` on the core; `CORE_API_URL`, `CORE_WEBHOOK_SECRET`, `INTERNAL_SERVICE_TOKEN`, `BUSINESS_DATABASE_URL`, `BUSINESS_R2_BUCKET` on the business side. Added to each `.env.example`.

## Clean-up

These go first because each one would otherwise be copied into the new structure.

- [ ] Finish and commit the Supabase exit (`docs/migration/supabase-exit-plan.md`): the deleted `supabase.ts` files, Better Auth migration `0006_better_auth.sql` and the auth changes in the API and app.
- [ ] Remove Supabase mentions from `AGENTS.md` and `docs/TradieMate_GTM_Phases.md`.
- [ ] Carry out ADR-0003: remove the marketplace escrow routes, schema and web pages.
- [ ] Commit the synced design (`design/`) and docs (`docs/specs/`, `docs/decisions/`) on their own, separate from code.
- [ ] Decide what `enterprise_clients` and `enterprise_jobs` become (Risks), before organisations are added.
- [ ] Review the old Project docs (Master Context File, Tradie App Context) that still describe the first design and stack.

## Done when

| Step | Done when |
| --- | --- |
| 1. Clean-up | No Supabase import or mention left (`grep -ri supabase` finds only the exit plan). Marketplace escrow gone. Design and docs committed. |
| 2. Tooling | A test import from `tradie-mate-business/` into `tradie-mate-api` fails lint. A change only in `tradie-mate-web/` runs only the web CI job. Every workspace extends `tsconfig.base.json`. |
| 3. Organisations | Every tradie has exactly one OWNER organisation. All API tests pass. Jobs, customers and invoices have `org_id`. Existing mobile flows unchanged in a manual run. |
| 4. Entitlement snapshot | `org_entitlements` updates within one request of a Stripe test webhook, and `version` goes up by one. Reads no longer merge on every request. |
| 5. Outbox and internal API | Event written in the same transaction as the change; rollback leaves none. A wrong signature gets 401. `outbox-dispatch` retries until a test receiver returns 200. |
| 6. Shared packages and web | `buildDefaultSite` and the section components have unit tests. The free profile page matches the current one in a side-by-side check. |
| 7. Business scaffold | Panel, sites and worker start with `npm run dev:business` against their own database. The worker receives `entitlements.changed` from a local core and updates its cache. Nothing in `tradie-mate-business/` imports an app. |

## Risks and open questions

- **Adding `org_id` to busy tables.** Jobs, customers and invoices are the core of the app. Add the column as nullable, backfill in batches, then set it required in a later migration. Run against a copy of production data first.
- **Two team models at once.** Until `tradie_groups` is fully replaced, code could read either. Keep the old names as views for one release only, and remove them in a dated follow-up.
- **Enterprise dispatch.** `enterprise_clients` lets a property manager send jobs straight to a tradie by API key. That is close to TradieMate assigning jobs, which the spec rules out. Options: keep it as a separate integration that creates jobs in the tradie's organisation, or retire it. Needs a decision before step 3.
- **Usage limits per tradie or per organisation.** `usage_counters` and the free plan's 30 jobs a month are per tradie today. For a crew this needs a rule: per seat or per organisation.
- **Mobile app outside the workspace.** Using shared packages from React Native needs a path alias or a small build step. Only `domain` and `contracts` are likely to be needed.
- **Still open from ADR-0006.** Server-rendered or static published sites; Next.js route handlers or a separate Fastify `tradie-mate-business/api`; JWT with JWKS or a session call for `@tradiemate/auth`; custom hostname provider.
