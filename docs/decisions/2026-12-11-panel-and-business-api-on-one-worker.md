# ADR-0053 — Serve the Panel and Business API from one Cloudflare Worker

## Metadata

- **Date created:** 2026-12-11
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-business/panel` and the Business database client if an injectable client factory is needed for Workers. This decision covers source and disposable local verification.
- **Related specs:** [Business website and panel](../specs/2026-11-28-business-website-and-panel.md) · [Panel API and Core integration](../specs/2026-12-02-panel-api-completion-and-core-wiring.md)

## 1. Context & Problem to Solve

[ADR-0052](2026-12-11-cloudflare-web-and-core-vps.md) approved the current source consolidation. The Panel's custom Node entry point calls both Next.js and Fastify on one HTTP socket. A Worker build enters through the Next.js adapter's Fetch handler. The adapter does not start the repository's custom Node entry point, so an unmodified Worker build can render the Panel while leaving its Business endpoints unmounted.

The requested Worker artifact must serve the Panel and its Business HTTP endpoints together. The existing [Core and Business data boundaries](2026-11-28-business-website-service-architecture.md) and [live storefront checks](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md) constrain the transport change. Core remains an independent service. The Business database package remains separate and the existing Business background worker owns Astro builds and queue consumption. The Cloudflare runtime source uses the B2 approval process in [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 2. Proposed Options & Trade-offs

### Option A — One Fetch entry point for Next.js and Business HTTP

1. **Bundle both HTTP surfaces.** Use one Worker entry point in the Panel workspace, with the Next.js adapter serving the UI and the Business HTTP handlers serving `/v1/*`, `/docs`, `/health`, `/events/core`, and storefront traffic. Route using the request hostname and the existing path contracts. Browser requests continue to use relative `/v1` URLs. Verify the generated artifact with the pinned Next.js version. OpenNext provides a custom entry point that can delegate to its generated Fetch handler. Check the existing Fastify handlers through Cloudflare's Node HTTP bridge first. If the bridge is incompatible with any required handler behavior, keep the Business logic and mount it through Fetch-compatible handlers in the same artifact. Preserve the Node entry point for local use. [OpenNext custom Worker](https://opennext.js.org/cloudflare/howtos/custom-worker) · [Cloudflare Node HTTP bridge](https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/)
2. **Keep dependencies specific to the runtime.** Validate Worker secrets and bindings at the server boundary. Use request-scoped PostgreSQL I/O against the existing Business database with the restricted runtime role and tenant-scoped transactions. Use the existing private R2 artifacts and stream the response after checking the original public hostname and the current publication state with Core. Keep the existing Core service credential and network boundary. Use the canonical client IP provided by Cloudflare on the public ingress path and preserve shared rate-limit keys. [Cloudflare database connections](https://developers.cloudflare.com/workers/databases/connecting-to-databases/) · [Request-scoped I/O](https://developers.cloudflare.com/workers/observability/errors/#cannot-perform-io-on-behalf-of-a-different-request)
3. **Prove private Redis and queue compatibility.** The configured local Redis uses loopback. Define and test the Worker connection using a compatible private transport to the existing Business Redis before declaring the artifact deployable. Test both the rate limiter and the BullMQ producer to the same queue the existing Node worker consumes. A VPC `PING` is only an initial connectivity test. Cloudflare's VPC socket API uses a binding, is in beta, and currently has plaintext TCP limitations. Validate the producer, TLS requirements and request lifetimes against the selected transport. Keep any new queue provider, network provisioning, or changes to transport security behind a separate approval if the existing transport cannot be reused. [Workers VPC](https://developers.cloudflare.com/workers-vpc/) · [VPC TCP behavior](https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/#tcp-via-connect)
4. **Check the complete artifact.** Add a single Workers-runtime test that opens the Panel and reaches `/v1/me` from the same origin, checks an authenticated fixture request, and delivers a signed Core event to the queue. Fail the Worker verification when any required binding or route is absent. Local verification uses disposable infrastructure and temporary configuration. Cloudflare account settings, production bindings, DNS, traffic cutover, and any change to Core or mobile source are outside this source change. The eventual cutover needs the existing Core sender pointed at the Worker's `/events/core` URL or routed there by compatible ingress.

**Advantages.** One artifact verifies and deploys both HTTP surfaces, and the Panel uses the same origin for its API. The existing Node worker continues to process background jobs.

**Trade-offs.** Bundling either HTTP bridge requires a compatibility check under the actual Worker runtime. PostgreSQL, Redis and Core reachability remain required for their respective flows. The UI and API share a deployment and availability boundary. The cost baseline is the Workers account price in ADR-0052, with the existing Neon, Redis and R2 services. Any additional paid network service needs a separate cost estimate and approval.

### Option B — Cloudflare renders the UI and proxies to the current Node origin

This is a possible interim routing setup under ADR-0052. It keeps a live Business HTTP origin behind the Cloudflare UI. The requested target serves both surfaces within the same Worker artifact, so this option stays an interim deployment choice.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Verify the Panel landmarks, headings, labels and alerts after serving the UI through the Worker. Preserve the existing announcements for session checks, failed requests and enquiry submission. Verify that the unavailable storefront keeps a descriptive heading and main landmark.

### 3.2. Keyboard & Navigation

Check keyboard focus on sign-in and on returning to the requested Panel page. Verify visible focus and retry controls during a temporary API outage, and exercise Escape and focus return for existing overlays.

### 3.3. Visual, Cognitive & Motor

Verify that styles and fonts load in the Worker preview, and check existing WCAG AA contrast, 44×44 targets or 48×48 field-use targets where applicable, and reduced-motion behavior. Check that authorization and availability messages remain readable on narrow screens.

## 4. Verification Plan

The local Worker uses a Fetch router for the shared Business handlers. The Fastify proof reached route registration, where Workers rejected dynamic code generation. The generated `.open-next/worker.js` now loads the combined entry point, and the existing Node entry point serves the same route groups locally. The build protects dotenv files with server-only variables from being embedded by OpenNext.

- [x] Run Panel type-check, lint, production build, UI tests, and Business HTTP tests. Run the database and background worker checks affected by the database client change. All 210 tests across those three suites passed.
- [x] Build and run the single artifact in the Workers runtime with disposable bindings. Verified the UI and its JavaScript asset, same-origin `/v1/me`, authenticated tenant-scoped fixtures, route and asset isolation between hosts, API docs, and health.
- [x] Verify signed webhook acceptance, BullMQ handoff, invalid signature rejection and replay, shared rate limiting, and refusal to serve the combined app with a missing R2 binding.
- [x] Verify live and suspended storefronts, no-store behavior, private R2 streaming, concurrent tenant isolation, and the existing unavailable response during a Core fixture outage. Verified that request sockets were released with the Worker still running.
- [ ] Verify sign-in and return URL, keyboard focus, headings, labels, alerts, touch targets and reduced motion in the preview. Capture the actual browser accessibility tree when Playwright MCP is available.
- [ ] Verify production Worker access to the TLS Redis endpoint, PostgreSQL, private R2 and the authenticated Core endpoints before cutover. Local tests used loopback fixtures and a Core stub.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Repository requester in chat
- **Date approved:** 2026-12-11
- **Notes / Attached conditions:** Implement source and test locally. Cloudflare deployment, Core API and mobile app are outside scope.
