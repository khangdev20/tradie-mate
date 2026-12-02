# ADR-0016: Share Core sign-in with the Business panel

## Metadata

- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web`, `tradie-mate-api`, `tradie-mate-business/panel`, `tradie-mate-business/api`, and `packages/auth`
- **Related specs:** [Auth flow, Step 3](../specs/2026-11-30-auth-flow.md#build-order-and-acceptance) · [Business website and panel](../specs/2026-11-28-business-website-and-panel.md)
- **Related decisions:** [ADR-0006 Business service](2026-11-28-business-website-service-architecture.md) · [ADR-0007 service authentication](2026-11-28-core-outbox-and-internal-entitlements-api.md) · [ADR-0009 Business init](2026-11-29-business-init.md) · [ADR-0013 session profiles](2026-11-30-auth-step-2-session-profiles.md) · [ADR-0014 C1 backfill](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md)

## 1. Context & Problem to Solve

The Business panel redirects to a Core API sign-in URL that has no sign-in page. Its verifier calls Better Auth's `get-session`, which lacks the organisation and role context Business needs to authorize site management. Core already owns the mobile account and credential. Step 3 uses the same account for a separate browser session and makes Core's approved Step 2 resolver authoritative for Business access.

The panel is the authenticated site-management surface. Published Astro sites and their custom domains remain public and outside the app cookie domain. The mobile sign-in contract, site entitlements, and Business database ownership follow the existing decisions. Invitations, the profile switcher, expanded account controls, and anonymous form protections are separate rollout steps.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Core sign-in and profile resolution

**Browser sign-in and session lifecycle**

- Add `/sign-in` to the official web app using Core Better Auth's existing phone OTP, email/password, Google and Apple sign-in paths. Keep Core's provider verification and OTP limits. On protected panel entry, call Business `GET /v1/me`. Redirect missing or expired sessions to the official sign-in page with a return URL.
- Validate `return_to` before sign-in and again before navigation, including after a social callback. Require an exact configured panel origin and a permitted panel path. Use the canonical panel home for an absent or invalid target. The official web app, Core API, panel and Business API must use the configured app domain in HTTPS staging and production.
- Have Core issue the shared `HttpOnly`, `Secure`, `SameSite=Lax` cookie for the app parent domain in staging and production. Use host-only cookies for local development. Allow credentialed browser calls only from the configured first-party origins needed by each API. The panel keeps credentials out of JavaScript storage and forwards the cookie through its existing API client.
- Keep session issuance, renewal and sign-out on Core's browser-facing auth paths. Let the normal web auth session check renew the browser cookie on panel entry and during ongoing use under Core's existing renewal policy. The internal resolver stays read-only with respect to session lifetime. On sign-out or expiry, clear panel session and tenant query state. Show a distinct retry state if Core is unavailable so an outage does not create a sign-in loop.

**Business authorization**

- Replace the `get-session` verifier with a server-side call to `POST /internal/sessions/resolve`, using the existing server-only service token and forwarding only the selected user credential. When a bearer header is supplied, use it as the selected credential and reject an invalid bearer without falling back to a cookie. Validate the response shape and expiry, including the returned account, profile, organisation and role. Missing or invalid context grants no access.
- Use `GET /v1/me` as the live panel bootstrap and require an `owner` or `manager` profile for panel routes. An owner or manager only gets the actions allowed by the existing role and plan checks. A `tradie` receives a no-access state with guidance to contact the business owner. Unknown roles are denied. Scope all site reads and writes to the organisation confirmed by Core and preserve existing entitlement checks.
- Apply the spec's 30-second success cache only to ordinary reads, capped by the authoritative session expiry and keyed by the selected credential type and a hash of the credential. Bootstrap and writes always resolve live. A required lookup that fails denies access. Cached reads may remain available until expiry if Core becomes unavailable between lookups. Responses carrying private tenant data, including `/v1/me`, use `Cache-Control: no-store` regardless of the internal verifier cache.
- For Business writes, require the expected profile ID with the request. Treat it as a precondition only and check it against the freshly resolved profile before accessing tenant data. Refuse the write with a conflict when fallback occurs or the profile no longer matches. The panel refreshes context, discards stale tenant queries, and asks the user to retry without automatically replaying the write. Require a trusted exact `Origin` on cookie-authenticated writes. Keep credential values, cookies and the service token out of logs and browser responses.

**Rollout and trade-offs**

- Before enabling the panel flow in an environment, confirm C1 target reconciliation and a deployed, verified Step 2 resolver. Test the four sign-in methods and cookie behavior on the chosen staging domains. If the integration needs to be withdrawn, take the new panel flow out of service and keep authorization closed while Core mobile sign-in continues.
- Shared sign-in avoids a separate account store and keeps role decisions in Core. Live bootstrap and writes add a Core round trip. Ordinary cached reads can lag role changes or revocation by up to 30 seconds. A write already authorized and in flight may complete before a later revocation is observed because Core and Business use separate databases.

### Option B (Alternative considered) — Extend the raw Better Auth session response

Continue calling `get-session` and attach organisation and role to that response for Business. This looks like a smaller change, but it would duplicate Step 2's profile eligibility, fallback and expiry rules or expose Business-specific context through a general auth endpoint. The internal resolver keeps that contract with the service that owns it.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Use a single sign-in heading, a semantic form, visible labels, and named buttons for each sign-in method. Associate validation text with its field and announce send, sign-in, session expiry, no-access and retry states once without reading every OTP countdown tick.
- Use clear headings for the no-access and temporary outage states. Keep retry and sign-in actions named and reachable. Communicate when a site change was refused so the user can review the active organisation before retrying.

### 3.2. Keyboard & Navigation

- Match focus order to the visible form, support keyboard submission, and move focus to the code field after a successful send. Keep an obvious focus indicator through the whole flow. Focus the destination heading after return from sign-in or on entry to the no-access state.
- Support password managers and full OTP paste and autofill. Keep back navigation and browser history usable through sign-in, redirects and error recovery.

### 3.3. Visual, Cognitive & Motor

- Reuse approved [Design System v2 tokens](../web_design_system_v2_spec.md). Verify WCAG AA contrast, including `4.5:1` for normal text and `3:1` for large text and relevant control boundaries. Use targets of at least `44×44` CSS px and prefer `48×48` for primary field-facing actions.
- Verify at narrow widths and enlarged text. Distinguish error, expiry and insufficient access in text, retain recoverable input where safe, and respect `prefers-reduced-motion`.
- **Superseded for `/sign-in` presentation:** [ADR-0019](2026-12-01-web-sign-in-design-system.md) rebuilds the official web sign-in UI on the shared kit with pointer-first sizes (38–40px on fine pointers, ≥44px on `pointer: coarse`). Auth behaviour in this ADR is unchanged.

## 4. Verification Plan

- [x] Confirm C1 reconciliation on Neon development and on the disposable browser fixture. Run Core and Business API type-check and tests, panel type-check and production build, and official web type-check, lint and production build.
- [x] Verify local browser email sign-in, safe return URLs, session renewal and sign-out. Verify first-party HTTPS cookie attributes with the configured parent domain in Core and build a fixture public site as anonymous static HTML.
- [x] Verify `owner`, `manager`, `tradie`, unknown-role and cross-organisation cases through the panel or protected Business routes. Confirm a denied publish when the website entitlement is absent.
- [x] Exercise credential precedence, expiry, cookie write origins, service-token rotation and refusal, resolver outage, the read-cache TTL and a profile change between reading and writing. Confirm the stale write performs no tenant mutation and a failed required lookup grants no access.
- [x] Capture accessibility trees for sign-in, panel, no-access and recovery states. Verify keyboard submission, destination heading focus, and no horizontal overflow at 390 px. Sign-in control heights follow [ADR-0019](2026-12-01-web-sign-in-design-system.md) (pointer-first with a 44px touch floor), not a fixed 48px button.
- [ ] On the chosen staging domains, verify live phone, email, Google and Apple sign-in and the complete shared-cookie flow. Confirm published sites and custom domains remain accessible anonymously without the app cookie.
- [ ] Complete the staging manual screen-reader, enlarged text and reduced-motion pass across sign-in and recovery.

### Verification evidence

- Core passed 109 tests and Business API passed 14. The API verifier caps ordinary cached reads at 30 seconds or session expiry, whichever comes first. Live bootstrap and writes bypass that cache. The browser write sends the rendered profile as `X-Expected-Profile-Id`, which Business checks before touching tenant data.
- Orca browser verification against disposable Core and Business databases reached the requested panel route after email sign-in. Owners and managers saw their own organisation's site. Managers could not open Payments, tradies saw the no-access page, and a direct cross-organisation publish returned 404. An actual stale-profile publish attempt displayed a recovery notice, cleared the old site view and created zero versions. Stopping the fixture Core showed the retry state without a sign-in loop.
- The browser renewed a session whose expiry was shortened to 27 days and revoked that browser session on sign-out. Core's HTTPS configuration emitted `Secure`, `HttpOnly`, and `SameSite=Lax` attributes with the configured parent domain. Browser responses omit bearer credentials, including credentials nested in session lists. Published Astro output stayed static.
- Use the [Business sign-in configuration](../../tradie-mate-business/README.md#business-panel-sign-in) for staging. Local verification used separate disposable databases and fixture accounts. Hosted deployment and external provider verification remain open.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-11-30
- **Notes / conditions:** Approved in chat with a request to implement Step 3. Confirm the configured first-party domains and provider credentials before staging rollout. The 30-second maximum read-cache window and expected-profile write precondition apply.
