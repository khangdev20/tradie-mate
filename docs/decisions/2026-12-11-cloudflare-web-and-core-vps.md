# ADR-0052 — Serve public web traffic on Cloudflare and reserve VPS capacity for Core

## Metadata

- **Date created:** 2026-12-11
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web`, `tradie-mate-business/{panel,api,sites,worker}`, Core deployment and ingress
- **Related specs:** [Business website and panel](../specs/2026-11-28-business-website-and-panel.md), [Panel API completion and Core wiring](../specs/2026-12-02-panel-api-completion-and-core-wiring.md)

## 1. Context & Problem to Solve

The deployment goal is to serve the landing page and published Business websites on Cloudflare and prioritize VPS capacity for the Core API. The intended endpoint is one standalone API service, Core Fastify, with Business HTTP handlers in the Next.js Panel project. The public web app includes a landing route as well as sign-in and parameterized tracking and profile routes. Business currently uses a Fastify origin, static Astro builds in private R2, a separate Business database, and a persistent BullMQ consumer.

This proposal uses Cloudflare Workers for a new runtime purpose under [ADR-0015 B2](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md). The Business cutover supersedes the UI-only Panel and standalone Fastify Business HTTP service decisions in [ADR-0006](2026-11-28-business-website-service-architecture.md) and [ADR-0009](2026-11-29-business-init.md). The Core and Business data ownership and the per-request storefront gate in [ADR-0041](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md) apply throughout.

## 2. Proposed Options & Trade-offs

### Approved source changes

Move both Next.js apps to root-level `app/` directories. Move the Business HTTP source into the Panel workspace and serve it on the Panel's Node HTTP listener. Reuse the existing Business routes in-process so the source migration preserves streaming, direct socket and trusted-proxy IP handling, signed raw webhook bodies, and the existing tests without keeping a separate API process. Panel API requests use the same origin. Keep the Business queue consumer as a separate process. Core API and mobile app source and deployment are outside the approved scope. The Cloudflare configuration and rollout below describe the target for a future deployment decision.

### Option A — Cloudflare for HTTP delivery, VPS capacity for Core

1. **Landing first.** Prerender the existing landing route in `tradie-mate-web` and serve its HTML and assets through Workers Static Assets where the build can deliver them directly. Verify the behavior of existing runtime routes, including sign-in, reset, tracking, and profiles. Use a compatible Next.js deployment adapter for any routes that need a runtime, chosen by a staging test against the repo's pinned Next.js version. Keep existing URLs and the [web design system](../web_design_system_v2_spec.md).
2. **Business sites and Panel second.** Keep the existing Astro publishing pipeline and private R2 bucket. Use Cloudflare for SaaS to route the existing platform subdomains and customer domains to a Worker. The target is the Business Next.js deployment with the Panel, public request handlers, and Core event receiver in `tradie-mate-business/panel`. Put the Route Handlers under `panel/app/` if the proposed layout without `src/` is approved. Route by hostname while preserving the distinct public and authenticated origins. Retain the existing HTTP paths or provide compatible routing for existing published forms, clients, and webhooks. Migrate the `/v1` Panel endpoints, `/public/enquiries`, `/public/track`, public HTML and asset delivery, and `/events/core` before retiring the Fastify origin. Stream the published artifacts from private R2 after the existing host and publication checks.
3. **Protect Core capacity and data.** Keep Core Fastify and its background jobs on Node with capacity reserved for the API. Keep the approved Neon AU databases separate and Redis private. Keep the Business BullMQ consumer on Node. If its Astro builds share the VPS, run that consumer in a separate service with bounded build concurrency and container CPU and memory limits. Confirm that a site build and replay backlog fit within the measured spare capacity for Core. Keep Core health monitoring and database restore verification in the VPS rollout.
4. **Prove connectivity before switching origins.** Test the edge runtime with the pinned framework, tenant-scoped Postgres transactions, private Redis access for rate limits and BullMQ job submission, and authenticated access to Core internal endpoints. Preserve the existing service credential boundary and configured network controls. Reuse the existing Business origin while any gate remains unverified. If a critical dependency requires Node, stage the merged Business Next.js handlers on an independently limited Node service with Cloudflare in front while evaluating edge compatibility. This preserves the landing rollout and a migration path to retiring the standalone Business Fastify service.

**Advantages.** Static delivery moves assets and bytes away from the VPS. A successful Business cutover removes one HTTP runtime and lets the Panel call Business endpoints on its own origin. Business site builds stay asynchronous.

**Trade-offs.** Each gated public HTML and enquiry request still depends on Core. Workers delivery reduces VPS asset traffic, while the status-call rate and latency remain part of Core capacity planning. Serving the Panel and storefront from one deployment gives them a shared release and failure boundary. A single VPS remains a point of failure for Core.

**Cost basis.** As of 2026-12-11, direct Workers Static Assets requests are free. Workers Free allows 100,000 script requests per day and 10 ms CPU per invocation. Workers Paid starts at USD 5 per account per month and includes 10 million requests and 30 million CPU milliseconds monthly. Start with Free for the landing if staging confirms direct asset delivery. Budget for Paid when the dynamic Business traffic goes live. R2 Standard includes 10 GB-month of storage, 1 million Class A operations and 10 million Class B operations monthly, with free direct egress. Cloudflare for SaaS includes 100 custom hostnames on its self-serve plans, with additional hostnames listed at USD 0.10 each. Treat VPS, database, Redis, domains and usage overages as separate budget lines. Measure Worker invocations, CPU, R2 reads and Core request volume in staging before estimating a total. [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Cloudflare for SaaS plans](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/)

### Option B — Cloudflare landing with the existing Business origin

Cloudflare serves the landing first and fronts the existing Business Fastify and Panel deployments. Business runtime and queue dependencies keep their existing deployment model. This is the smallest first step and supports rollback during the Business migration. It leaves the standalone Business API and the existing VPS or origin load for gated public delivery.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Verify that the prerendered landing preserves landmarks, heading order, and accessible names. Preserve the same form labels, field error associations, and announcements on enquiry success, rate limits and failures. Serve the existing semantic unavailable page for gated content where appropriate. Confirm `main` and a descriptive `h1` on that page.

### 3.2. Keyboard & Navigation

Compare landing and storefront navigation, keyboard focus order and visible focus against the current origin. Verify that sign-in and return redirects land on the intended page and that enquiry submission and retry leave a usable keyboard path. Test modal focus, Escape and focus return where those interactions already exist.

### 3.3. Visual, Cognitive & Motor

Verify loaded fonts and styles, WCAG AA contrast, and the existing 44×44 minimum interactive targets or 48×48 field-use targets where applicable. Check reduced motion and the readability of retry and unavailable messages on mobile. Confirm that CSS and image delivery works on both platform and customer domains.

## 4. Verification Plan

The source migration passed Web and Panel type-check, lint and production builds. The landing remained prerendered. The Panel UI passed 110 tests and the Business server passed 87 tests against disposable PostgreSQL and Redis. A local production process served the Panel, health, API docs, and gated storefront requests on one socket and accepted a signed fixture webhook into Redis. The deployment checks below apply to a later rollout.

- [ ] Run `type-check`, `lint`, and `build` for `tradie-mate-web`. Run the Panel type check, production build and affected tests. Run `type-check` and `npm test` for Core if its code changes. Run the relevant Business API and worker suites against disposable infrastructure.
- [ ] Preview the actual Workers runtime. Verify direct landing asset delivery, deep links, sign-in and return URLs, password reset, profile and tracking. Record Worker invocations and CSS and font delivery.
- [ ] Verify DNS and TLS on a staging wildcard hostname and a customer hostname. Confirm the original hostname reaches the gate, the Panel cookie stays on its intended domain, and published objects remain private and inaccessible through alternate URLs.
- [ ] Verify tenant isolation, shared rate limits, per-request publication checks, immediate suspension under paused queue conditions, and the existing `503` behavior during a Core outage. Test JSON and form-urlencoded enquiries, traffic, and signed event replay. Confirm publish, rollback, and queue recovery after process restart.
- [ ] Compare Core latency, error rates and VPS resource usage during a representative public traffic burst, an Astro build, and a backlog replay. Check health monitoring and rehearse restoring a backup. Revert Cloudflare routing to the existing Business origin if the gates or resource limits fail.
- [ ] Check keyboard, screen reader, touch targets and reduced motion in the browser. Capture the Accessibility Tree with `browser_snapshot` if Playwright MCP is available for the affected web flows.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Repository requester (chat)
- **Date approved:** 2026-12-11
- **Notes / Attached conditions:** Source changes only. Core API, mobile app, Cloudflare configuration and deployment are outside scope.
