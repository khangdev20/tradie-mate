# ADR-0012: Harden core and mobile authentication

## Metadata

- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api` (Core / App API), `tradie-mate-app`
- **Related spec:** [TradieMate auth flow, Step 1](../specs/2026-11-30-auth-flow.md#build-order-and-acceptance)
- **Related decisions:** [ADR-0007 internal service authentication](2026-11-28-core-outbox-and-internal-entitlements-api.md), [ADR-0009 Business initialization](2026-11-29-business-init.md), [ADR-0010 schema alignment](2026-11-29-schema-alignment-both-databases.md), [ADR-0011 migration fixes](2026-11-29-schema-alignment-fixes.md)

## 1. Context & Problem to Solve

Core uses Better Auth for phone OTP, email and password, Google, and Apple. Its two Fastify guards apply different checks, and protected core routes require a bearer header even when a valid Better Auth cookie is available. Development-only branches can mint or accept mock credentials based on `NODE_ENV` alone. The app stores two copies of the same session credential in MMKV under a key shipped with the app and uses a refresh route that returns the same credential.

The mobile OTP wrapper counts successful sends by phone using separate Redis reads and writes. The public Better Auth phone endpoint reaches the SMS sender through a separate path. Social sign-in has two app contracts. The legacy method mutation routes write to a mirror table and can tell users a sign-in method was added or removed without changing how Better Auth signs them in.

Step 1 can ship before the personal-org backfill and requires no schema migration. ADR-0009’s cookie and trusted-origin configuration remains the basis for subsequent panel work. The session profile, internal session lookup, Business verifier, panel sign-in, verified account controls, and public customer traffic belong to later steps. See the [auth flow spec](../specs/2026-11-30-auth-flow.md) and the [Feature Guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) for product context.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — One core guard and one mobile session credential

**Core session guard and development fixtures**

- Consolidate protected Core API routes on one Fastify guard backed by `auth.api.getSession`. Accept a Better Auth cookie or bearer credential and preserve the `req.user` and `req.tradie` context, active-account checks, and route-specific onboarding or verification guards. A supplied bearer credential takes precedence, and an invalid bearer returns `401 UNAUTHORIZED` without trying a cookie. A valid session for an inactive account returns `403 ACCOUNT_INACTIVE`.
- For cookie-authenticated writes through the Core API guard, require a trusted `Origin` using core’s configured origins. Keep Better Auth’s own origin validation on `/api/auth/*`. Ensure cookie renewal and sign-out propagate the relevant `Set-Cookie` headers, and verify that sign-out revokes the selected session. ADR-0007’s internal service-token checks and signed webhook checks remain on their own routes. See [Better Auth bearer authentication](https://better-auth.com/docs/plugins/bearer) and [Better Auth security](https://better-auth.com/docs/reference/security).
- Default `AUTH_DEV_MOCK` to off. Gate all fixed-credential sign-in branches and mock bearer acceptance on the flag plus development mode. Fail startup when the flag is set outside development. Remove both the duplicate guard and the unused `@fastify/jwt` registration and dependency. Keep `JWT_SECRET` as Better Auth’s configured secret so existing sessions can still validate.
- Propose a 30-day Better Auth session, renewed on use at most once every 24 hours, as in the auth spec. The server is authoritative for expiry. Return accurate expiry metadata wherever the existing API contract includes it. See [Better Auth session management](https://better-auth.com/docs/concepts/session-management#session-expiration).

**OTP delivery limits**

- Apply one Core API send policy before generating or dispatching a code. Route the mobile canonical and legacy wrappers and all enabled Better Auth paths that send a phone OTP through it, including any phone password-reset send route. Reserve quota once per send, using the originating request’s client IP. Derive that IP from the connection or a configured trusted proxy, and ignore untrusted forwarded headers.
- Validate and normalize Australian numbers to `+61` E.164 before counting. Use Redis to atomically enforce a 30-second cooldown per phone, a maximum of five sends per rolling hour per phone and 20 per rolling hour per IP. Keep the six-digit code, five-minute validity and three verification attempts per code. A throttled request returns `429 RATE_LIMITED` with `Retry-After` in seconds for the longest applicable wait. See the [Better Auth phone-number plugin](https://better-auth.com/docs/plugins/phone-number) and [client IP guidance](https://better-auth.com/docs/concepts/rate-limit#connecting-ip-address).
- If Redis is unavailable, return a temporary service error without sending an SMS. Await the Twilio send and report delivery-request failures as retryable service errors. A reserved attempt still counts on a provider error because the provider may have accepted the request. Keep codes, credentials, and raw phone numbers out of logs and use opaque identifiers for phone quota keys.

**Social sign-in and method mutations**

- Add `POST /auth/social` with `{ provider: "google" | "apple", idToken }`. Use Better Auth to validate the native credential and return the standard mobile session and account metadata. Existing provider links sign in by verified provider identity. When matching by email would create a new link, require both the provider’s verified email and a verified email on the existing account. Exclude `@phone.tradiemate.local` addresses. If the installed Better Auth version cannot enforce the full rule consistently across mobile and direct endpoints, reject same-email implicit linking until the rule can be enforced and direct users to their existing sign-in method. See [Better Auth account linking](https://better-auth.com/docs/concepts/users-accounts#account-linking).
- Disable `POST /auth/link/:provider` immediately. Also disable `DELETE /auth/unlink/:provider`, which currently reports success after editing only the mirror. Authenticated calls to either route receive `410 AUTH_METHOD_CHANGE_UNAVAILABLE` and make no writes. Keep `GET /auth/methods` as a compatibility read during this step. Proof-based management and moving that read to Better Auth belong to Step 5. If a shipped or current client exposes the retired actions, show a plain-language unavailable state and keep sign-in available through already configured methods.

**Mobile storage and rollout**

- Persist one bearer token in `react-native-keychain`, backed by iOS Keychain or Android Keystore. Read it during app bootstrap before enabling authenticated requests. Keep the existing biometric app lock separate. Store only non-secret metadata in MMKV. Remove fake-refresh calls, timer and interceptor logic, duplicate credential state, and retries premised on refreshing the same token. See the [React Native Keychain guide](https://oblador.github.io/react-native-keychain/docs/).
- On first launch after an upgrade, prefer an existing secure credential. Otherwise move the legacy access token into secure storage and verify the write before deleting both token keys from MMKV. Make the migration safe to resume after interruption. On a secure-storage failure, pause authenticated requests, preserve queued work, and provide an accessible retry or re-sign-in path. Any successful migration or sign-in removes the legacy copies. Sign-out clears the secure token and any remaining legacy token keys.
- A definitive auth failure from a protected request prompts re-sign-in and pauses offline replay. Network errors and public sign-in failures leave existing session state alone. Preserve cached work and queued operations on expiry, then resume replay only when the authenticated `tradie_id` matches the account that queued the work. Keep entries with uncertain ownership paused and reuse the original idempotency keys where present. Step 2 adds `/auth/me`, and later work covers offline schema changes.
- Deploy Core compatibility first, then release the updated mobile app. Keep `/auth/request-otp`, `/auth/verify-otp`, `/auth/oauth/callback`, `/auth/sso`, and `/auth/refresh` working for the transition release. Route the OTP and social aliases through the same hardened paths while preserving their payload shapes. Keep the legacy mirrored `refresh_token` in payloads that older builds consume until retirement. The updated app ignores it, and `/auth/social` returns a single token. Send a `Sunset` header with the published retirement date on deprecated routes, including the disabled link route. Retire the compatibility routes and mirrored field after one app release has shipped without those calls. Publish the retirement date as part of rollout.

**Advantages and trade-offs.** One guard and one OTP policy give both existing and future clients consistent behavior. Reading secure storage adds an asynchronous bootstrap step. Keeping legacy contracts for one release reduces upgrade disruption but delays server cleanup. Phone and IP limits reduce SMS abuse, with possible delays for crews sharing a network. `Retry-After` gives users a clear time to try again, while service errors report outages separately from quotas. Users who formerly relied on implicit linking may need their original sign-in method if Better Auth cannot enforce the verified-email rule in this release.

### Option B (Alternative considered) — Patch each existing entry point independently

Adding separate checks to the two guards, the mobile OTP wrapper, and the direct Better Auth route has a smaller initial diff. It leaves multiple places to maintain the same policy and retains the duplicate mobile credential and refresh flow. A shared guard and a single OTP policy cover both old and new callers during rollout.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Keep the existing mobile sign-in and onboarding screens. Expose the screen heading, phone field, six-digit code field and resend control with descriptive native labels and roles. Expose disabled and busy states via `accessibilityState`. Support OTP autofill and pasting the full code.
- Announce failed sends, rate-limit instructions, the return of the Resend action, secure-storage errors, and re-sign-in prompts in the user’s language with VoiceOver and TalkBack. Announce state changes once, without reading every countdown tick. Keep errors visible near the relevant input or action.

### 3.2. Keyboard & Navigation

- Keep focus order aligned with the visible flow and retain visible focus for hardware-keyboard users. After a successful send, move focus to code entry. If a send fails, stay on the current screen and keep the relevant input or action reachable. When Resend becomes available, preserve the current focus.
- Use inline states for the new messages and recovery actions. Preserve the existing back navigation and native keyboard behavior.

### 3.3. Visual, Cognitive & Motor

- Use existing mobile design tokens. Meet WCAG AA contrast with at least `4.5:1` for normal text and `3:1` for large text and control boundaries or focus indicators. Give each action a `44×44` minimum target and use `48×48` for primary field-facing actions where possible. Check font scaling and both mobile themes. See the [approved mobile component library decision](2026-11-28-mobile-ui-component-library.md) and [Design System v2](../web_design_system_v2_spec.md).
- Explain invalid codes, send cooldowns, temporary outages, and expired sessions with text. Give an actionable retry time or sign-in action and explain that queued work is saved when re-sign-in is required. Respect the system Reduce Motion setting, including immediate state transitions for error and timer feedback.

## 4. Verification Plan

The checked items reflect the recorded Step 1 results below. Open items need their own verification evidence.

- [x] Run Core `npm run type-check` and `npm test`. Verify account creation, session lookup and revocation on disposable PostgreSQL with the existing migration.
- [x] Verify that production and test startup reject `AUTH_DEV_MOCK=1`.
- [x] Verify the concurrent OTP cooldown and both hourly send caps with real Redis.
- [x] Run mobile `npm run type-check`, `npm run lint` with zero errors, and `npm test -- --runInBand`. Build iOS and Android debug binaries.
- [x] In an isolated Android fixture, verify OTP rate limits and invalid codes, sign-in, Keystore recovery after a full restart, and the expired-session prompt.
- [ ] Record coverage for bearer and cookie requests, invalid or conflicting credentials, inactive accounts, trusted origins for cookie writes, session renewal, preserved onboarding guards, and unchanged access policies for public and service-authenticated routes.
- [ ] Verify that development with `AUTH_DEV_MOCK` off rejects mock credentials and development with the flag on can use the fixtures. Confirm Better Auth validates real sessions after JWT plugin removal.
- [ ] Record coverage for all OTP send paths and concurrent requests across multiple API instances. Verify `Retry-After`, AU normalization, trusted-proxy IP handling, five-minute code expiry, three verification attempts, and Redis and Twilio failure behavior. Stub Twilio for automated tests and record a live delivery check.
- [ ] Verify live Google and Apple sign-in, invalid provider credentials, existing provider links, email collisions and placeholder email handling. Confirm both legacy method mutations return `410` with no writes. Test compatibility payloads and `Sunset` headers with the previous shipped mobile build.
- [ ] Complete iOS and Android runtime checks for fresh install, in-place upgrade, interrupted migration, secure-store failure and recovery, biometric unlock, storage cleanup, and the absence of refresh calls. Check that expiry and re-sign-in preserve queued work and that a different account cannot replay it.
- [ ] Check the changed states on iOS with VoiceOver and Android with TalkBack. Exercise hardware-keyboard focus, touch targets, large text, both themes, OTP paste and autofill, and Reduce Motion.

### Verification evidence

- Core type-check and 98 tests passed. A disposable PostgreSQL database verified account creation, session lookup and revocation using the existing migration. Real Redis verified the concurrent cooldown and both hourly caps. The startup check rejected mock-enabled production and test processes.
- Mobile type-check and 63 tests passed. Lint reported zero errors. iOS and Android debug builds passed. An isolated Android fixture verified OTP rate limits and invalid codes, sign-in, Keystore recovery after a full restart, and the expired-session prompt. The iOS simulator required a signing identity with Keychain entitlements for runtime validation.
- Live Twilio, Google and Apple checks, validation with the previous shipped binary, and the manual screen-reader pass remain open.

### Rollout configuration

- Set `AUTH_TRUSTED_PROXIES` to the Core API's proxy addresses when it runs behind a proxy. Set `BETTER_AUTH_URL` to the public Core API URL.
- Set `AUTH_LEGACY_SUNSET` to the date published for the transition release. The default is `2027-03-01`.
- Use the same Google web client ID for Core's `GOOGLE_CLIENT_ID` and the mobile app's `GOOGLE_WEB_CLIENT_ID`. For iOS, set the app's iOS Google client ID and reversed client ID build setting. Use a provisioning profile with Sign in with Apple enabled. [Google iOS setup](https://react-native-google-signin.github.io/docs/setting-up/ios) · [Apple capability setup](https://developer.apple.com/documentation/xcode/configuring-sign-in-with-apple)

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Approved in chat with a request to implement Step 1.
