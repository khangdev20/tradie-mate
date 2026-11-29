# ADR-0009: Init TradieMate Business — five runnable apps with one end-to-end publish flow

## Metadata
- **Created:** 2026-11-29
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-business/* (api, worker, db, sites, panel)`, light touch on `tradie-mate-api` (2 auth changes), `packages/*` (contracts, auth, ui, site-sections, **site-schema → v2**), repo root (workspaces, scripts, CI, eslint boundaries)
- **Revisions:** 2026-11-29 (2nd) — spec updated to add **Templates from day one**: site-schema v2 (separating layout/content), a 9th `templates` table, 2 template routes, seeding 3 free templates, the `TEMPLATE_REQUIRED` error code. Moved back to PENDING pending re-approval.
- **Related spec:** `docs/specs/2026-11-29-business-init.md`
- **Depends on:** ADR-0006 (Business website service architecture, APPROVED), ADR-0007 (core outbox + internal entitlements API, APPROVED)

---

## 1. Context & Problem to solve

The `tradie-mate-business/` directory has already been renamed and declared as a workspace at the repo root, but the five sub-apps (`api`, `worker`, `db`, `sites`, `panel`) are still only empty shells (containing only a `README.md` and empty sub-directories). The goal of the Init step is to turn these empty shells into five runnable apps, with **exactly one working end-to-end flow**:

> A plan change in core (`entitlements.changed`) → unlocks publish permission → `POST /sites/:id/publish` builds a site **from a template** using Astro → uploads to R2 → the customer can open the page at `<slug>.<site domain>` on staging.

**Templates present from day one (2nd spec addition).** A site splits into two parts: the **layout** decided by the template, and the **content** (text, prices, images) owned by the tradie. `SiteDocument` v1 mixed the two parts within each section, so switching templates would wipe out the tradie's text. For that reason, init replaces it with **schema v2** *before* a real site exists (v1 has no data yet, so no migration is needed). Templates go into the data model right from the first migration because later a template store will sell templates, and changing the site format once real sites exist is very expensive.

**No product screen is built at this step.** Each screen must still have its own UI ADR per AGENTS.md stage 2. The panel has only a single page listing sites to prove the wiring.

**Existing constraints:**
- Follows ADR-0006 (Astro static one-build-per-site, R2, Cloudflare for SaaS, separate AU Postgres) and ADR-0007 (HMAC-signed outbox, internal entitlements API).
- Every app must match the core stack (Fastify v5 + TS, Drizzle, BullMQ, Zod, Vitest) so one person can work both sides.
- Import boundaries: no app in `tradie-mate-business/` may import `tradie-mate-api`; API↔worker connect only through the Redis queue, not through imports.
- Auth uses core's Better Auth via a cross-subdomain cookie; the panel never holds a token.

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): Init following the exact layout and contract in the spec, 8 sequential PRs

- **Technical description:**
  - **Five workspaces** `@tradiemate/business-<app>` matching the directory tree in the spec exactly.
  - **Site-schema v2 (`packages/site-schema`):** `schemaVersion: 2`. `layoutSection = { id, type, variant, hidden }`; `templatePreset = { templateId, sections: layoutSection[], theme }`; `siteContent` keyed by section type (hero, priceList, emergencyBar, header, suburbs, guarantee, …) — the part the tradie owns; `siteDocument = { schemaVersion:2, slug, templateId, layout: layoutSection[], themeOverrides: Partial<SiteTheme>, content: siteContent }`. Switching templates = replacing `layout`, **keeping** `content` + `themeOverrides` unchanged. Sections that draw data from core (licence, recent work, reviews, trust bar, book, pay) are not in `content`; they are filled at build time. The theme the customer sees = preset theme + the `themeOverrides` above.
  - **DB:** the first migration creates **9 tables** (`sites`, `site_versions`, `site_assets`, `custom_domains`, `enquiries`, `traffic_daily`, `entitlements_cache`, `event_inbox`, **`templates`**). Every table **except `templates`** has `org_id`, `created_at`, `updated_at`; every query filters by `org_id`. `sites` adds a `template_id` column. `templates` is **global, not per-org**: `id, name, trades, tier (free|paid), stripe_price_id, preset (TemplatePreset jsonb), preview_images, status`; only seed/admin writes it. Run with `drizzle-kit migrate` on `BUSINESS_DIRECT_DATABASE_URL`.
  - **Seed:** `db/src/seed/templates.ts` seeds **3 free templates** (Clean, Photo first, Local services). At init each preset uses only the `hero` section; the other sections are added to the preset when they are built later.
  - **API (Fastify v5):** 8 routes — `GET /health`, `POST /events/core` (verifies the HMAC on the raw body before parsing, queues `apply-event`, returns 200 immediately), `GET /v1/sites`, `POST /v1/sites`, `PUT /v1/sites/:id/draft`, **`GET /v1/templates`** (lists live templates with tier/price/whether already purchased), **`PUT /v1/sites/:id/template`** (replaces the layout with a preset, keeping content + theme; allowed for an unpurchased paid template to preview), `POST /v1/sites/:id/publish` (checks the `website` flag; for a paid template it additionally checks `template:<id>`). Two plugins in order: `session` (who, from core) → `plan` (what the org may do, from cache). Error shape `{ error, code, details? }` same as core; codes: `UNAUTHORIZED` 401, `FORBIDDEN_ROLE` 403, `PLAN_REQUIRED` 403, `CORE_UNREACHABLE` 503, `VALIDATION` 422, **`TEMPLATE_REQUIRED` 403** (states the template name + price).
  - **Worker (BullMQ, separate Redis):** 4 queues — `apply-event` (writes `event_inbox` idempotently by event id; upserts `entitlements_cache` only when `version` is higher), `build-site` (Astro build → R2 `sites/<site_id>/v<n>/`, one build per site at a time), `reconcile` (3am Brisbane), `cache-sweep` (marks cache > 1h as stale every hour). Only the worker writes `entitlements_cache` and `event_inbox`.
  - **Sites (Astro static):** registers 1 `hero` section in `sectionRegistry`, completes `renderSite` (renders per v2 `layout` + `content`); no client directives → the output has no JavaScript. `build(siteDocument, coreData)` is the function the worker calls.
  - **Template flag via outbox:** a purchased template arrives as a `template:<id>: true` flag in `entitlements.changed`, over the same outbox path. The purchase flow (Stripe Checkout, core webhook) is **not** in init; but the publish check already reads this flag.
  - **Panel (Next.js 16):** 1 route `/sites` listing the org's sites with Create/Publish buttons and build status; uses `@tradiemate/ui`; not signed in → redirect to core signin; all data goes through the business API via React Query, never touching the DB.
  - **Contract with core:** 4 touchpoints (session check, plan events in, plan pull, job/money reads — the last not needed at init). Three of them already exist in core; you only need to set `BUSINESS_WEBHOOK_URL`.
  - **CI:** a `business` workflow runs on changes to `tradie-mate-business/**` or `packages/**` (install, lint boundaries, type-check, Vitest, `next build`, an Astro test build of a fixture site). Deploy only on `main`, one job per app.
- **Pros:** Sticks closely to the 2 approved ADRs; each PR is small and independently verifiable in CI; keeps boundaries clear; one person can work both sides.
- **Cons / Trade-offs:** 8 sequential PRs are slower than doing it all at once; requires 2 auth changes in core (adding the panel URL to Better Auth `trustedOrigins`, enabling the cross-subdomain cookie).
- **Risks & Mitigations:**
  - *Cross-subdomain cookie not reaching the panel* → verify with the real signin flow on staging before closing the panel step.
  - *Build race from multiple publishes on the same site* → the "one build per site at a time" lock in `build-site`.
  - *Core events repeating or arriving before business understands the type* → `event_inbox` idempotent by id; store and skip unknown types.
  - *Switching templates losing the tradie's text* → separate layout/content in schema v2; a switch only replaces `layout`, keeps `content`; switching back and forth recovers the old layout.
  - *Changing the site format after real sites exist is very expensive* → put v2 + templates in the **first migration**, while no v1 data exists yet.

### Option B (Alternative considered): Fold everything into one big PR
- **Why not chosen:** Hard to review, hard to verify each layer in CI, large blast radius; contrary to "one PR per step" in the spec.

### Resolved open questions (settled with the user on 2026-11-29)

| # | Open question (spec) | Decision |
| --- | --- | --- |
| 1 | Does the API use Fastify v5? | **Yes** — same as core (same plugins, error shape, tests) |
| 2 | Move the event hook from the worker to `POST /events/core` on the API? | **Agreed** — the worker has no HTTP server |
| 3 | Where do the panel + 2 services run? | **Not yet decided** — does not block init code; affects only deploy/host, to be settled before deploying to staging |
| 4 | AU Postgres provider for the business DB? | **Neon** (AU region) — same as core |
| 5 | Real `<app domain>` and `<site domain>` | **Placeholders** in `.env.example` (`<app domain>`, `<site domain>`); real values filled in later. The constraint stays: the site domain must be a **different registrable domain** from the app domain |
| 6 | One site per org at init, more needed later? | **One site per org** at init |

---

## 3. Pre-Decision Human Accessibility & UX Audit

The Init step is mostly backend/infrastructure (api, worker, db, sites-build). **The only parts that touch the user interface** are the **Panel** (`/sites`) and the **Sites output** (Astro static pages). The audit below applies to those two parts; the api/worker/db apps are `N/A — Backend/Infra only`.

### 3.1. Semantics & Screen Reader
- **Panel `/sites`:** uses real semantics — `<main>` wrapping the page, `<h1>` for the page title, the site list as `<ul>/<li>` or a `<table>` with `<caption>`/`<th scope>`; the Create/Publish buttons are real `<button>`s (not clickable `<div>`s) from `@tradiemate/ui`. Build status that changes dynamically uses `aria-live="polite"`. Each Publish button has a clear label including the site name (e.g. `aria-label="Publish site Dave Plumber"`), not just the bare word "Publish".
- **Sites output (Astro):** each page has exactly one `<h1>`, the `hero` section uses a `<section>` with a heading; images have `alt`. Because the output has no JS, there is no dynamic state needing `aria-live`.

### 3.2. Keyboard & Navigation
- **Panel:** Tab order follows reading flow; a clear `:focus-visible` focus indicator (using core tokens). There is no modal at init; if Publish opens a confirm later, that would need a focus trap — noted for that screen's UI ADR.
- **Sites output:** static pages, standard `<a>` links, the browser's default keyboard navigation is enough.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** the Panel uses `@tradiemate/ui` tokens that already meet AA (≥ 4.5:1 normal text, 3:1 large text/components). No literal colors added.
- **Touch target:** the Create/Publish buttons and site rows are ≥ `44x44px` (prefer `48x48px` per DS v2).
- **Errors & states:** build status (queued/building/live/failed) and the `PLAN_REQUIRED`/`CORE_UNREACHABLE`/`TEMPLATE_REQUIRED` errors are shown with **text + a status label**, not by color alone. API error codes always carry a human-readable `reason`; `TEMPLATE_REQUIRED` states the template name and price so the tradie understands what they need to buy.
- **Reduced motion:** if the panel has any animation (a build spinner) → respect `@media (prefers-reduced-motion: reduce)`.

> **Note:** The panel at init is a "shell proving the wiring", not a product screen. Real product screens still need their own UI ADR with a full A11y audit.

---

## 4. Verification Plan

Following the 8-step build order in the spec (one PR per step, done when that step's check is green in CI; step 3 can run in parallel with 2–5):

- [ ] `npm install` at the root installs all 5 apps as workspaces; `npm run dev:business` starts api + panel + worker.
- [ ] `tradie-mate-business/db` migrates a clean Postgres with the first **9 tables** and **seeds 3 free templates**.
- [ ] The API returns `GET /health`; rejects a request without a valid core session (401).
- [ ] An `entitlements.changed` event signed by the core worker reaches `entitlements_cache`; a repeated event or an older version → changes nothing.
- [ ] `website` flag on: `POST /sites/:id/publish` builds **from a template** with Astro, uploads to R2, and the page opens at `<slug>.<site domain>` on staging.
- [ ] Flag off → 403 `PLAN_REQUIRED`; stale cache + core not responding → 503 `CORE_UNREACHABLE`; both with a `reason`.
- [ ] Switching templates keeps **all content unchanged**; switching back recovers the layout.
- [ ] Publishing with a paid template the org has not purchased → 403 `TEMPLATE_REQUIRED`.
- [ ] The panel shows a single page, signs in via core, and lists the org's sites.
- [ ] Lint boundaries green for the renamed directory; type-check + tests green across every app.
- [ ] CI deploys the business app only when only `tradie-mate-business/**` changes.
- [ ] Type-check / Lint / Vitest for every affected workspace (api, worker, db, sites, panel) + `tradie-mate-api` if the 2 auth changes are touched.
- [ ] *(Panel touches web + Playwright MCP available)* Capture the Accessibility Tree with `browser_snapshot` of the `/sites` page to verify ARIA roles, labels, heading hierarchy before reporting done. Note: the browser MCP only opens a public URL or a localhost added under Settings → Browser → Local preview origins.

---

## 5. Human Sign-off
- **Decision:** `APPROVED` (2nd — the Templates part has been approved)
- **Approver:** `Khang Vo`
- **Approval date:** `2026-11-29`
- **Notes / Attached conditions:**
  - 1st (2026-11-29, APPROVED): settled Q1 Fastify=yes, Q2 event hook to API=ok, Q4 Postgres=Neon AU, Q6 one site per org; Q3 hosting not yet decided; Q5 domain placeholders.
  - **2nd (pending approval):** the spec adds **Templates from day one** — site-schema **v2** (separating layout/content), a 9th `templates` table (global), `sites.template_id`, 2 routes (`GET /v1/templates`, `PUT /v1/sites/:id/template`), the `TEMPLATE_REQUIRED` error code, seeding 3 free templates. Step 1 was coded to the old spec (8 tables, schema v1) and needs to align after approval.
