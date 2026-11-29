# ADR-0006: The website builder and Business panel are a separate service, with a separate DB, sharing auth and entitlement through an outbox

## Metadata
- **Created:** 2026-11-28
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-business/*` (new), customer-facing links (SMS, email, PDF) in `tradie-mate-api`, `packages/*` (adding `site-schema`, `site-sections`, `contracts`, `auth`), `tradie-mate-api` (outbox, internal API), `tradie-mate-web` (the free profile sharing the same sections), root `package.json` (workspaces), CI
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md` (the Decisions so far, Architecture, Entitlement sync, Source code layout sections)

---

## 1. Context & Problem to solve

The product adds a paid part:
- **Website add-on**: the tradie gets their own site with templates, tradie-specific sections (price list, warranty, before/after, suburbs...) and a custom domain.
- **Business panel**: businesses manage crew, customers, schedule, payments, reviews, traffic, reports.

The design lives on the canvas; the boards are named `Site*.dc.html` in the `design/` directory.

Requirements from the product owner:
- The website builder and panel are a **separate service, deployed separately**, with a **separate DB**. The core DB must not bloat with site content, traffic and logs.
- They may **share** a part: login (Better Auth), **entitlement** and payment (Stripe), plus a bit of source code.
- The existing free profile stays as is. The website is an add-on sold on top.

Existing constraints:
- Core is Fastify + Drizzle + Better Auth (`tradie-mate-api/src/config/auth.ts`).
- The core schema already has `teams.ts`, `enterprise.ts`, `xero.ts`, `subscriptions.ts`.
- The monorepo uses npm workspaces (`packages/*`, `tradie-mate-api`, `tradie-mate-web`).
- `packages/domain` (containing `entitlements.ts`) and `packages/ui` already exist.

Questions to decide:
1. Where does the source code live?
2. If the two DBs are separate, how does entitlement sync?
3. Which data belongs to which side?

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): A `tradie-mate-business/` directory in the monorepo, separate deploy and DB, one-way entitlement sync through an outbox

**Technical description**

Source code structure:

```text
tradie-mate/
  tradie-mate-api/      Core API (Fastify), deployed separately, core DB
  tradie-mate-app/      Mobile app (React Native)
  tradie-mate-web/      Landing, free profile, customer pages (Next.js)
  tradie-mate-business/             Website service, deployed separately, separate DB
    panel/              Next.js: panel + editor (UI only), at sites.<app domain>
    api/                Business's own API (framework settled in a later implementation ADR)
    sites/              Astro: published sites — static build per site, at <slug>.<site domain> + custom domain
    worker/             Background jobs: DNS/SSL (Cloudflare for SaaS), receiving webhooks from core, aggregating traffic, rebuilding sites on events
    db/                 Drizzle schema + migrations for the business DB
  packages/             Shared libraries, not deployed on their own
    domain/             (existing) money, GST, entitlement types
    ui/                 (existing) web design system
    site-schema/        NEW: zod schema for the site JSON and each section
    site-sections/      NEW: React components for sections, rendered with no client-side JS
    contracts/          NEW: event/webhook types, HMAC signing, client to call the core API
    auth/               NEW: Better Auth session check on the business side
```

Who owns which data:

| Business owns | Core owns |
| --- | --- |
| Site JSON, versions, theme, images uploaded for the site | User, session, organisation, member, role |
| Custom domain and status | Entitlement, Stripe subscription |
| Enquiry before it becomes a job | Job, customer, quote, invoice, payment, Xero |
| Traffic events and daily totals | Licences and documents, check dates |
| Site publish logs | Reviews |

The panel's Customers, Schedule and Payments screens **read from the core API**, not copying data into the business DB.

Entitlement sync (one-way, core is the source of truth):
1. The Stripe webhook fires only to core. Core updates the organisation's `entitlements` and increments `version`.
2. **Outbox**: in that same transaction, core writes an `entitlements.changed {org_id, flags, version}` event into the `outbox` table. Core's worker sends an HMAC-signed webhook to `tradie-mate-business/worker`, retrying with backoff until it receives a 200.
3. Business upserts `entitlements_cache` **only when the new `version` is greater than the current one**, so it is idempotent and tolerant of out-of-order events. Business has no other way to write this table.
4. **Pull on demand**: if the cache is empty or older than 1 hour, call `GET /internal/orgs/:id/entitlements`. Publishing, connecting a domain, and inviting a person beyond the seat count always re-ask core before acting.
5. Core not responding and cache stale: a running site keeps serving, but new publishes and new invites are blocked.
6. **Nightly reconcile**: business sends `{org_id, version}`, core returns the orgs that are out of sync, business re-pulls those orgs.
7. The session carries only `org_id` and `role`. Plan entitlements are always taken from the cache.

Other core events use this same outbox: a document checked or expired (removes the badge within at most 15 minutes), a member added or removed, a new review, account deletion. Each event type is defined once in `packages/contracts`.

Customer-facing links on the tradie's domain:
- Every link sent to a customer (tracking `/t/`, quote `/q/`, payment `/pay/`, review `/r/`) uses the organisation's public address. With a custom domain it is `davesplumbing.com.au/t/…`, with the add-on but no domain yet it is `daves-plumbing.tradiemate.site/t/…`, with only the free profile it is `tradiemate.site/daves-plumbing/t/…`.
- The data (location, ETA, quote, invoice, Stripe payment) is still handled by core. `tradie-mate-business/sites` only draws the page on the tradie's domain, fetching data from core's internal API using the token in the link, using the site's logo and colors.
- This is the only event flow from business to core: `domain.activated` and `domain.removed`, sent by HMAC-signed webhook. Core stores the public address. Every place that builds a link (SMS, email, invoice PDF, QR) calls one shared function to get this address.
- Apple Pay and Google Pay need each domain registered with Stripe. The business worker registers on domain activation and removes on domain removal.
- Tokens in links are random, not invoice numbers. A tracking link expires when the job is done, a payment link expires once paid.
- Removing the add-on or domain: while the domain still points to us, these paths redirect to the platform address. Reminders and later messages always create a fresh link using the current address.
- A text SMS sender name (up to 11 characters) is optional in Settings. Customers cannot reply to that message, so the message always includes the tradie's phone number.

Boundary rules:
- Apps import only from `packages/*`. `tradie-mate-business/*` and `tradie-mate-api` do not import each other. Enforced by ESLint `no-restricted-imports`.
- Packages do not import apps.
- Each side has its own `DATABASE_URL` and R2 bucket, with the DB in the AU region.
- The root `package.json` adds `tradie-mate-business/*` to `workspaces`.
- CI deploys by path: a change to `tradie-mate-business/**` deploys only business. A change to `packages/**` builds both, each side deploying separately.

**Pros**
- The core DB does not bloat. Business changing its schema and deploying does not affect core.
- Sharing sections between the free profile, the paid site and the preview editor means all three show the same thing.
- Entitlement has exactly one source of truth. The outbox guarantees no event is lost. The version guarantees no overwrite with stale data.
- If a separate team arises later, splitting `tradie-mate-business/` into its own repo is easy, just publish `packages/*`.

**Cons / Trade-offs**
- More infrastructure: the outbox table, a webhook-sending worker, an internal API, a reconcile job.
- Entitlement may lag a few seconds after payment. The panel must have an "Activating" state.
- The panel depends on the core API for job, customer and invoice data. If core is slow, the panel is slow.

**Risks & Mitigations**
- *Webhook lost or failing for a long time*: retry with backoff, nightly reconcile, pull when the cache is stale.
- *Internal API exposure*: accept only requests with an HMAC signature or a service token, restrict to the internal network, log.
- *Data types drifting between the two sides*: every payload is a zod schema in `packages/contracts`, with a version per event type.
- *Licence badge still showing after expiry*: the `document.expired` event plus at most 15 minutes of cache. An end-to-end test is a gate condition for phase 1.

### Option B (Alternative considered): A separate repo for the website service from the start
- **Why not chosen:** would require publishing and versioning the shared packages from day one, slow while sections and contracts still change a lot. A monorepo with strict boundaries gives the same deploy independence. The repo can be split later.

### Option C (Alternative considered): Business reads the core DB directly, or shares one DB
- **Why not chosen:** goes against the requirement to separate the DBs. Core could no longer change its schema freely. A single query incident in business could slow down the tradie app in use out on the job.

### Option D (Alternative considered): Put entitlement in the JWT/session, or have business listen to the Stripe webhook itself
- **Why not chosen:** with a JWT, a mid-cycle plan change leaves the token carrying the old entitlements until it expires. With the Stripe webhook, two places interpreting the same subscription drift apart easily.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only` for the structure and sync part of this ADR. The two UI touchpoints are handled as follows:
- **The "Activating" state after buying the add-on**: announced with text in an `aria-live="polite"` region, not just a spinner or color. When done, move focus to the "Edit site" button.
- **When core does not respond and publish is blocked**: the Publish button becomes disabled with a line of text explaining the reason and what to do. Not just dimming the button.

The accessibility of each panel and editor screen will have its own UI ADR when the interface is built.

---

## 4. Verification Plan
- [ ] Unit test: upserting `entitlements_cache` skips an event with a `version` less than or equal to the current one. Receiving the same event twice does not change the result.
- [ ] Core integration test: updating entitlement and writing the outbox are in the same transaction. On rollback, there is no event.
- [ ] Integration test: a wrong HMAC signature causes the webhook to be rejected with 401.
- [ ] Purchase flow test: Stripe test mode, from Checkout to the core webhook, outbox, business, then publish gets unlocked.
- [ ] Expired document test: the badge disappears from the published site within at most 15 minutes.
- [ ] Customer link test: when the domain is active, the tracking and payment SMS use `https://<custom domain>/t/…` and `/pay/…`. When the domain is removed, old links redirect to the platform address. Apple Pay works on the custom domain.
- [ ] Core-not-responding test: the site keeps serving, publish and invite are blocked with a clear message.
- [ ] ESLint blocks cross-imports between `tradie-mate-business/*` and `tradie-mate-api`. CI deploys only the service that changed.
- [ ] Type-check, lint and test for every affected workspace.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Approval date:** `2026-11-28`
- **Notes / Attached conditions:** The four open questions have been settled:
  1. **Site publish:** static build per site. No SSR reading a snapshot. The 15-minute badge rule is guaranteed by rebuilding the site on `document.expired`/`document.checked` events, with at most 15 minutes of cache at the CDN layer.
  2. **Business API:** there is a **separate** `tradie-mate-business/api`, split from `tradie-mate-business/panel`. The framework is not yet settled (Fastify like core, or another) — decided in a separate implementation ADR when building `tradie-mate-business/api`. `tradie-mate-business/panel` (Next.js) is UI only, calling `tradie-mate-business/api`.
  3. **How business checks the session:** call the **core session API** (not verifying a JWT/JWKS itself). `packages/auth` wraps this call.
  4. **Custom hostname + SSL:** **Cloudflare** (Cloudflare for SaaS custom hostnames).

Structure update per decision 2: add `tradie-mate-business/api/` alongside `panel/`, `sites/`, `worker/`, `db/`.
