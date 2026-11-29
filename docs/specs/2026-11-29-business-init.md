# TradieMate Business: init spec

Nov 29, 2026 · @Khang Vo

## Goal

Init turns the empty `tradie-mate-business/` folders into five running apps with one end-to-end path working: a plan change in core unlocks publishing a site built from a template, and a visitor can open it. Templates are in the data model from the first migration, because the template store sells them later and changing the site format after real sites exist is costly. No product screens are built here; each screen still gets its own UI ADR (AGENTS.md, stage 2).

This spec is the input for an implementation ADR at `STATUS: PENDING_HUMAN_APPROVAL`. It builds on ADR-0006 (architecture) and ADR-0007 (core outbox), both approved.

**Done when**

- [ ] `npm install` at the root installs all five apps as workspaces, and `npm run dev:business` starts api, panel and worker together.
- [ ] `tradie-mate-business/db` migrates a fresh Postgres with the nine first tables and seeds the three free templates.
- [ ] The API answers `GET /health` and rejects a request with no valid core session (401).
- [ ] A signed `entitlements.changed` event from the core worker lands in `entitlements_cache`; a repeat or older version changes nothing.
- [ ] With the website flag on, `POST /sites/:id/publish` builds the site with Astro, uploads it to R2, and the page opens on `<slug>.<site domain>` in staging.
- [ ] With the flag off, publish returns 403 PLAN\_REQUIRED; with a stale cache and core not answering, it returns 503 CORE\_UNREACHABLE. Both carry a reason.
- [ ] The panel shows one page, signed in through core, listing the org's sites. No other screens.
- [ ] Lint boundaries pass for the renamed folder, and type-check and tests pass in every app.
- [ ] CI deploys only the business apps when only `tradie-mate-business/**` changes.
- [ ] A site switches template and keeps every piece of its content; switching back restores the layout.
- [ ] Publishing with a paid template the org has not bought returns 403 TEMPLATE\_REQUIRED.

## Folder layout

The folder is already renamed to `tradie-mate-business/` and the root workspaces list `tradie-mate-business/*`. Each app is its own npm workspace named `@tradiemate/business-<app>`.

```text
tradie-mate-business/
  api/                    @tradiemate/business-api
    src/
      app.ts              Fastify instance, plugins, routes
      server.ts           listen + graceful shutdown
      config/env.ts       Zod-checked env, exits on a bad value
      plugins/session.ts  core session check -> req.session {userId, orgId, role}
      plugins/plan.ts     reads entitlements_cache, pulls from core when stale
      routes/health.ts
      routes/templates.ts list templates, with owned or not
      routes/sites.ts     list, create, save draft, switch template, publish
      routes/events.ts    POST /events/core  (signed webhook in)
    test/
    Dockerfile
  worker/                 @tradiemate/business-worker
    src/
      index.ts            BullMQ workers + schedules
      jobs/apply-event.ts upsert cache by version, queue rebuilds
      jobs/build-site.ts  Astro build -> R2 upload
      jobs/reconcile.ts   nightly version check with core
    Dockerfile
  db/                     @tradiemate/business-db
    src/schema/*.ts       Drizzle tables
    src/seed/templates.ts the three free templates
    src/client.ts         db() for api and worker
    drizzle/              migrations
    drizzle.config.ts
  sites/                  @tradiemate/business-sites
    src/pages/index.astro renders one SiteDocument
    src/build.ts          build(siteDocument) -> dist/
    astro.config.mjs      output: static
  panel/                  @tradiemate/business-panel
    src/app/(auth)/       sign-in redirect to core
    src/app/sites/        one list page
    next.config.ts

packages/site-schema/     changed at init: SiteDocument v2 (layout + content), TemplatePreset
```

The link from the API to the worker is a Redis queue, not an import. The API and the worker both import `@tradiemate/business-db`; nothing in the folder imports `tradie-mate-api`.

## Templates from day one

A site is split into two parts: the layout, which a template decides, and the content, which belongs to the tradie. Today's `SiteDocument` (schema version 1) mixes them inside each section, so switching template would wipe the tradie's words. Init replaces it with version 2 before any real site is saved; version 1 has no data yet, so nothing needs migrating.

```ts
// packages/site-schema, schemaVersion 2

// What a template decides. No words, prices or photos.
layoutSection   = { id, type: SectionType, variant: string, hidden: boolean }
templatePreset  = { templateId, sections: layoutSection[], theme: SiteTheme }

// What the tradie owns, keyed by section type. Kept on every template switch.
siteContent     = { hero?: { headline, subline?, showCallButton },
                    priceList?: { items[] }, emergencyBar?: { phone, availability },
                    header?: {...}, suburbs?: {...}, guarantee?: {...}, ... }

siteDocument    = { schemaVersion: 2, slug, templateId,
                    layout: layoutSection[],          // copied from the preset
                    themeOverrides: Partial<SiteTheme>, // brand colour, logo
                    content: siteContent }
```

**Rules**

- Switching template replaces `layout` with the new preset and keeps `content` and `themeOverrides` untouched. Content for a section the new template does not use is kept, so switching back brings it back.
- Sections whose data comes from core (licences, recent work, reviews, trust bar, book and pay) have no entry in `content`; they are filled at build time from core events, as now.
- The theme a visitor sees is the preset theme with `themeOverrides` on top, so a tradie's brand colour survives a template change.
- A template is free or paid. A paid one needs the flag `template:<id>` in the org's entitlements to publish; previewing and editing never need it.
- Init seeds the three free templates (Clean, Photo first, Local services). At init each uses only the hero section; the other sections are added to the presets as they are built.

## Stack

Everything matches core unless there is a reason not to, so one person can work on both. Rows marked Proposed need a yes in the implementation ADR.

| Area | Choice | Status | Why |
| --- | --- | --- | --- |
| API framework | Fastify v5, TypeScript | Proposed | Same as core: same plugins, error shape, tests |
| Validation | Zod, schemas from `packages/*` | Decided | Contracts and site schema already use Zod |
| Database | PostgreSQL 16, own database, AU region | Decided | ADR-0006 |
| ORM and migrations | Drizzle, `drizzle-kit` | Proposed | Same as core |
| Queue | BullMQ on its own Redis database | Proposed | Same as core; separate Redis keeps queues apart |
| Published sites | Astro, `output: static` | Decided | ADR-0006: one static build per site |
| Panel | Next.js 16, React 19, React Query | Proposed | Same as `tradie-mate-web`, shares `@tradiemate/ui` |
| File storage | Cloudflare R2, own bucket | Decided | ADR-0006 |
| Custom hostnames | Cloudflare for SaaS | Decided | ADR-0006; not used until the domain phase |
| Tests | Vitest | Proposed | Same as core |
| Runtime | Node 20 or later | Decided | Root `engines` |
| Hosting for api and worker | Docker on Railway, two services | Proposed | Core API already runs there |
| Hosting for panel | Not chosen | Open | See Open questions |

## Database

The first migration creates nine tables. Every table except templates has `org_id`, `created_at` and `updated_at`, and every query filters by `org_id`. Raw traffic events and the activity log come later with their screens.

![First tables: a site owns everything under it and points at one template](images/2026-11-29-business-init-tables.png)

| Table | Written by | Rule |
| --- | --- | --- |
| `sites` | API | One site per org at init, with a template\_id. `draft` holds a `SiteDocument`, checked by `parseSiteDocument` on every save |
| `site_versions` | API, worker | A publish copies the draft into a new version; the worker sets `build_status` (queued, building, live, failed) |
| `site_assets` | API | Uploads go to R2 under `sites/<site_id>/`; the row keeps size for limits |
| `custom_domains` | Worker | Table only at init; the domain flow comes in its own phase |
| `enquiries` | API | Table only at init |
| `traffic_daily` | Worker | Table only at init |
| `entitlements_cache` | Worker only | Upsert only when the incoming `version` is higher |
| `event_inbox` | Worker only | One row per core event id; a repeat id is ignored |
| `templates` | Seed and admin only | Global, not per org: id, name, trades, tier (free or paid), Stripe price id, preset (a TemplatePreset), preview images, status. A site points at one |

Migrations run with `drizzle-kit migrate` against `BUSINESS_DIRECT_DATABASE_URL`, the same way core does.

## Business API

Eight routes at init, all under `/v1` except health and the event hook. Every signed-in route runs two plugins in order: `session` (who you are, from core) then `plan` (what your org may do, from the cache).

| Route | Auth | Role | Plan flag | Does |
| --- | --- | --- | --- | --- |
| `GET /health` | None |  |  | Checks Postgres and Redis; used by the host's health check |
| `POST /events/core` | HMAC signature |  |  | Verifies `X-TradieMate-Signature`, parses with `coreEvent`, queues `apply-event`, answers 200 at once |
| `GET /v1/sites` | Core session | Any |  | Lists the org's sites |
| `POST /v1/sites` | Core session | Owner, manager | `website` | Creates the org's site with a starter `SiteDocument` and a slug |
| `PUT /v1/sites/:id/draft` | Core session | Owner, manager | `website` | Saves the draft after `parseSiteDocument`; 422 with the Zod path on a bad field |
| `GET /v1/templates` | Core session | Any | website | Lists live templates with tier, price and whether the org owns each one |
| `PUT /v1/sites/:id/template` | Core session | Owner, manager | website | Swaps the draft's layout for the template's preset and keeps content and theme overrides. Allowed for a paid template not yet bought, so the tradie can preview it |
| `POST /v1/sites/:id/publish` | Core session | Owner, manager | `website`, pulled fresh | Checks the website flag and, for a paid template, template:\<id>; creates a version, queues `build-site`, returns 202 with the version id |

**Error shape**, the same as core: `{ error, code, details? }`. Codes used at init: `UNAUTHORIZED` (401), `FORBIDDEN_ROLE` (403), `PLAN_REQUIRED` (403, says which flag), `CORE_UNREACHABLE` (503 on publish when the cache is stale and core does not answer), `VALIDATION` (422), TEMPLATE\_REQUIRED (403, names the template and its price).

**Why `/events/core` lives in the API, not the worker:** the worker has no HTTP server. The API only checks the signature and queues the event; the worker does the write.

## Business worker

One Node process with BullMQ, on its own Redis. Four queues at init.

| Queue | Trigger | Does | Retries |
| --- | --- | --- | --- |
| `apply-event` | `/events/core` | Inserts into `event_inbox` (skips a known id). For `entitlements.changed`, upserts `entitlements_cache` when the version is higher. For `document.*` and `review.added`, queues `build-site` for the org's live site | 5, exponential from 10 s |
| `build-site` | Publish, or an event | Loads the version, runs the Astro build into a temp folder, uploads to R2 under `sites/<site_id>/v<number>/`, then points the site at that prefix. One build per site at a time | 3, then `build_status = failed` with the error |
| `reconcile` | 3 am Brisbane, daily | For each org in the cache, asks core for its version and pulls the flags when they differ | Next night |
| `cache-sweep` | Hourly | Marks cache rows older than 1 hour as stale, so the next request pulls | none |

The worker writes `entitlements_cache` and `event_inbox`; nothing else does. When the API pulls fresh flags from core, it uses them for that request and queues an apply-event job with the answer, so the write still goes through the worker and its version check. The worker never serves HTTP.

## Panel and sites

Both ship as working shells that prove the wiring, not as product screens.

**Panel** (`sites.<app domain>`)

- One route, `/sites`, listing the org's sites with Create and Publish buttons and the build status. Plain HTML from `@tradiemate/ui`; the real screens wait for their UI ADRs.
- Signed out: redirect to the core sign-in, which sends the user back. The panel never stores a token; the browser sends the Better Auth cookie to the business API.
- This needs two core changes, small enough for the implementation ADR: add the panel URL to Better Auth `trustedOrigins`, and turn on cross-subdomain cookies so the cookie reaches `sites.<app domain>`.
- All data through the business API with React Query. No database access, no import of `@tradiemate/business-db`.

**Sites** (`<slug>.<site domain>`, a different registrable domain from the app so site pages cannot read app cookies)

- Astro with `@astrojs/react` renders `@tradiemate/site-sections` to HTML at build time, with no client directives, so the output has no JavaScript.
- Init registers one section, `hero`, in `sectionRegistry` and fills in `renderSite`, which today returns null. The other sections follow the canvas boards later.
- `build(siteDocument, coreData)` is a function the worker calls; there is no Astro dev server in production.
- R2 serves the files through Cloudflare with a 15-minute cache. The `/t`, `/q`, `/pay` and `/r` customer-link paths are not in the init.

## Contract with core

The business service touches core in exactly four ways at init. Three already exist in core; one needs a config value.

| Touchpoint | Direction | Shape | Shared code | Ready in core |
| --- | --- | --- | --- | --- |
| Session check | Business to core | Better Auth get-session with the user's cookie, mapped to `{ userId, orgId, role }` | `@tradiemate/auth` `SessionVerifier`, `requireRole` | Yes, Better Auth built-in; needs the two auth changes under Panel |
| Plan events | Core to business | `POST` signed body, header `X-TradieMate-Signature`, body is a `coreEvent` | `@tradiemate/contracts` `coreEvent`, `verifySignature` | Yes (ADR-0007): set `BUSINESS_WEBHOOK_URL` to `<business api>/events/core` |
| Plan pull | Business to core | `GET /internal/orgs/:id/entitlements`, bearer `INTERNAL_SERVICE_TOKEN`, returns `{ orgId, version, flags }` | `@tradiemate/contracts` `CoreApiClient` | Yes, route exists |
| Job and money reads | Business to core | Through `CoreApiClient` | `@tradiemate/contracts` | Not needed at init |

**Rules**

- The signature is checked on the raw body before parsing. A bad signature gets 401 and is not queued.
- An event is acknowledged with 200 once it is in the queue, not when it is applied, so core's retries stay short.
- Unknown event types are stored in `event_inbox` and ignored, so core can add a type before business handles it.
- `domain.activated` and `domain.removed` (business to core) are not in the init; they come with the domain phase.
- A bought template arrives as a flag `template:<id>: true` inside `entitlements.changed`, through the same outbox. The purchase flow (Stripe Checkout, core webhook) is not in the init, but the publish check already reads the flag.

## Config, local dev and CI

Each app checks its env with Zod at start and exits on a missing or bad value, like core. Secrets live in the host's variables, never in the repo; each app has an `.env.example`.

| Variable | Used by | Format |
| --- | --- | --- |
| `BUSINESS_DATABASE_URL` | api, worker | Postgres URL, AU region |
| `BUSINESS_DIRECT_DATABASE_URL` | db (migrations) | Postgres URL without a pooler |
| `BUSINESS_REDIS_URL` | api, worker | `rediss://` URL, not core's Redis |
| `CORE_API_URL` | api, worker | `https://` URL of the core API |
| `CORE_AUTH_URL` | api, panel | Where Better Auth lives in core |
| `OUTBOX_WEBHOOK_SECRET` | api | Same value as core, at least 32 characters |
| `INTERNAL_SERVICE_TOKEN` | api, worker | Same value as core, at least 32 characters |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | api, worker | Business bucket only |
| `SITE_BASE_DOMAIN` | worker, sites | For example `tradiemate.site` |
| `PANEL_URL` | api (CORS) | `https://sites.<app domain>` |
| `NEXT_PUBLIC_BUSINESS_API_URL` | panel | `https://` URL of the business API |

**Local dev**

1. Start Postgres 16 and Redis as AGENTS.md describes, then create a second database, `tradiemate_business`.
2. `npm run db:migrate -w @tradiemate/business-db`.
3. Start core (`npm run dev:api`, `npm run queue:worker -w tradie-mate-api`) with `BUSINESS_WEBHOOK_URL=http://localhost:4100/events/core`.
4. `npm run dev:business` starts the business API on 4100, the panel on 4200 and the worker.
5. R2 in dev: a local folder behind the same storage interface, switched by `STORAGE_DRIVER=local`.

**CI** (`.github/workflows`)

- A `business` workflow runs on changes to `tradie-mate-business/**` or `packages/**`: install, lint with the boundary rules, type-check, Vitest, `next build`, an Astro test build of a fixture site.
- A migration check runs every migration against an empty Postgres service container.
- Deploy jobs run only on `main`, one per app, each with its own Dockerfile.

## Build order

Eight steps, one pull request each. A step is done when its check passes in CI; step 3 can run in parallel with steps 2 to 5.

![Build order: two tracks meet at publish](images/2026-11-29-business-init-build-order.png)

Step 1 includes the site-schema v2 change and step 2 seeds the three free templates, so both tracks build on templates from the start. Step 1 also updates `eslint.config.boundaries.mjs`, which still names `business/**`, and the folder paths in ADR-0006, the business spec and the architecture doc.

## Open questions

- [x] Fastify for `business/api`, as proposed? ADR-0006 left it open.
- [x] The core event hook moves from the worker to `POST /events/core` on the business API, because the worker has no HTTP server. Core's `.env.example` points `BUSINESS_WEBHOOK_URL` at a worker host today. Agree?
- [x] Where do the panel and the two business services run: Railway beside core, or somewhere else?
- [x] Which Postgres provider for the AU-region business database?
- [ ] Real values for `<app domain>` and `<site domain>`. The site domain must be a different registrable domain from the app's.
- [ ] One site per org at init. Do we ever need more than one, for a business with two trades?
