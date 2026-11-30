# ADR-0013: Resolve each session to an active profile

## Metadata

- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api` (Core / App API and the internal contract used by Business), `tradie-mate-app`
- **Related spec:** [TradieMate auth flow, Step 2](../specs/2026-11-30-auth-flow.md#build-order-and-acceptance)
- **Related decisions:** [ADR-0007 internal service authentication](2026-11-28-core-outbox-and-internal-entitlements-api.md), [ADR-0010 schema alignment](2026-11-29-schema-alignment-both-databases.md), [ADR-0011 migration fixes](2026-11-29-schema-alignment-fixes.md), [ADR-0012 auth hardening](2026-11-30-auth-step-1-hardening.md), [ADR-0014 C1 identity backfill](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md)
- **Blocked by:** ADR-0014 (C1 identity backfill) must be approved and verified in the target database before profile-required resolution is switched on.

## 1. Context & Problem to Solve

Better Auth validates the credential. The Core guard then resolves `user.id` to `tradies.auth_user_id`, checks whether the account is active and attaches the account to the request. The session currently has no profile, so Core cannot tell a caller which organisation and role the account is using. The Business verifier expects this context. Step 3 will wire it to the new internal resolver.

ADR-0010 defines `organisations` and `profiles`, with one profile per account per organisation. ADR-0011 calls for a separate backfill decision for existing accounts. I found the schema and its existing indexes in the repository. The personal-org backfill is still a prerequisite to verify in the target database before enabling profile-required reads. The auth rollout can also follow the existing mobile onboarding and design system conventions. See the [schema review](../specs/2026-11-29-database-schema-review.md#product-rules-the-schema-must-hold) and [mobile component decision](2026-11-28-mobile-ui-component-library.md).

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Store one active profile per session

**Identity and database changes**

- `accountId` is `tradies.id`. `profileId` comes from `profiles.id`, and `orgId` and `role` come from that profile. An eligible profile belongs to the authenticated account, has `status = active` and belongs to an active organisation. Recognise only `owner`, `manager` and `tradie`.
- Add nullable `session.active_profile_id uuid` and declare `activeProfileId` as a server-owned Better Auth session field. Reject client writes to this field through generic Better Auth endpoints and expose profile context through the dedicated endpoints below. Resolve the stored pointer from a session that Better Auth has already authenticated. A nullable FK to `profiles.id` with `ON DELETE SET NULL` preserves sessions during later account and profile cleanup. Core checks profile ownership and status on each resolution because the FK guarantees existence only.
- Also add nullable `tradies.last_active_profile_id uuid` with the same FK behavior. This is a proposed addition to the spec’s data model. It lets a returning account resume its last explicitly selected profile after every session has expired or been revoked. Existing sessions keep their individual choices. New sessions use the saved preference if it is eligible, otherwise the personal owner profile. The first phone, email, Google or Apple sign-in starts on the personal owner profile.
- Reuse the profile primary key, `profiles_account_id_idx` and the existing unique `(org_id, account_id)` constraint. The C1 backfill must establish uniqueness for a personal org per owner, proposed as a unique index on `organisations(owner_id)` where `kind = 'personal'`. That index and the existing profile constraint let provisioning and backfill safely converge on the same rows. Use nullable additions without a default, indexes for non-null FK values, and `NOT VALID` FKs followed by separate validation. Follow ADR-0011’s row-count rule for creating indexes on existing tables and its migration safety check. [PostgreSQL constraints](https://www.postgresql.org/docs/16/ddl-constraints.html#DDL-CONSTRAINTS-FK) · [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/16/sql-altertable.html)

**Provisioning and deployment order**

1. Verify that the ADR-0010 and ADR-0011 migrations are applied in the target environment. The separate C1 identity-backfill ADR should define how existing memberships and owners map to profiles, including review of contradictory roles, incomplete signup records and duplicate personal orgs. Require that every account eligible to sign in has exactly one active personal org and one active owner profile in that org. Use the approved `OWNER` → `owner`, `ADMIN` → `manager`, and `MEMBER` → `tradie` mapping for verified legacy memberships. Pending invites grant no active profile. C1 must keep legacy membership writes, including removals, in sync with `profiles` until the new team flows take over. Leave customer, job and other tenant backfills to their own migrations.
2. Use a Postgres `AFTER INSERT` trigger on Better Auth’s `user` table to provision a `tradies` row, personal org and owner profile within the same database transaction as user creation. Share the idempotent personal-org provisioning operation with C1. This covers both mobile and direct Better Auth signup. Reuse existing account rows by auth user ID and avoid overwriting legacy profile details. Preserve provider-specific metadata and mirror writes through idempotent Better Auth hooks. The trigger performs local database writes only. Better Auth’s `after` hook runs after commit, so it cannot provide the atomicity required for identity provisioning. [Better Auth database hooks](https://better-auth.com/docs/concepts/database#database-hooks)
3. Set `active_profile_id` before delivering a new session. Check eligibility at session creation and again when the session is used. Leave existing sessions valid and resolve null pointers lazily to the personal profile. The onboarding recovery path for older accounts without a `tradies` row can still validate the Better Auth identity and finish setup, without granting access to organisation data. Verify backfill coverage with provisioning active, then enable profile-required resolution and release the updated mobile client. Keep the additive database changes in place if the read switch needs a rollback.

**Resolution and switching**

- Extend the Step 1 guard with shared Core resolution logic. Validate the Better Auth credential, load the account, then read the eligible profile and organisation. Add `{ accountId, profileId, orgId, role }` to the request and preserve existing onboarding, licence and ABN checks. Legacy routes continue to use their existing `tradie_id` data access until the separate tenant migration. A valid session for an inactive account returns `403 ACCOUNT_INACTIVE`. An invalid or expired session returns `401 UNAUTHORIZED`. An unknown role or a stored profile belonging to another account fails closed and is recorded as an integrity issue using identifiers and a request ID.
- A null pointer, a profile that is no longer active or an inactive organisation causes the resolver to persist the personal owner profile and send `X-Profile-Changed: 1`. A missing or ineligible personal profile returns `403 PROFILE_ENDED` and raises an operational signal. Apply fallback with a conditional update against the previously observed pointer so it cannot overwrite a concurrent explicit switch. If the pointer changed in the meantime, reread and resolve the winning choice. Fallback can finish a read. Any organisation-scoped mutation that encounters fallback returns `409 PROFILE_ENDED` with `X-Profile-Changed: 1` before applying the write. The client refreshes context and asks the user to retry. This is a proposed refinement to the spec’s general continue-on-fallback rule. It protects writes aimed at the previous organisation.
- `POST /auth/profile` authenticates the session and account, validates the requested profile against the account and active organisation, and updates only that session plus the saved account preference in a short transaction. Validate eligibility again inside the transaction and use a consistent lock order for competing switches and removals. Concurrent valid switches on the same session take effect in commit order. An already-selected profile is a successful retry. The switch uses Step 1’s trusted-origin guard for cookie requests. It returns a generic `404 PROFILE_NOT_FOUND` for a missing or foreign profile, and `403 PROFILE_ENDED` for the account’s own ended or ineligible profile. Persisted activity history remains attached to the original profile.

**API contract**

| Endpoint | Access and response |
| --- | --- |
| `GET /auth/me` | Cookie or bearer session. Returns a minimal `account` summary, `profiles` as `{ id, orgId, orgName, role }` for eligible profiles, and `activeProfile` in the same shape. Use Core’s normal success envelope. Keep the existing onboarding status endpoint for onboarding decisions. |
| `POST /auth/profile` | Cookie or bearer session. Accepts `{ profileId }` and returns the selected `activeProfile`. The response reflects the committed profile. |
| `POST /internal/sessions/resolve` | ADR-0007 service bearer in `Authorization`, with `{ kind: "bearer" \| "cookie", credential }` in the body for the user session. Use only the credential type supplied. `200` returns `{ accountId, profileId, orgId, role, expiresAt }` in Core’s success envelope. `expiresAt` is the authoritative session expiry in UTC. A fallback includes `X-Profile-Changed: 1`. An invalid service credential or user session returns `401`, and a refused account or profile returns `403`. |

- Put the resolver under the existing `/internal` service guard. Reuse constant-time comparison and the optional IP allowlist. Support the spec’s overlapping inbound token rotation via `INTERNAL_SERVICE_TOKEN_NEXT` for both internal routes. The resolver treats the user credential as sensitive, uses `Cache-Control: no-store`, and omits credentials from logs and JSON responses. Record failed resolutions using reason and request ID. Resolution is read-only with respect to the session lifetime. Step 3 defines how Business propagates cookie renewal when it becomes a browser caller.
- Step 2 ships the Core producer and a contract test. Step 3 switches the Business verifier and defines cache invalidation for changes to the active profile, including protection against writes using a stale profile. Step 4 adds switcher UI and invitations. Step 5 adds the audit-log rollout for profile changes with the other account controls.

**Mobile session context**

- Use `GET /auth/me` after restoring a session and after a protected response carries `X-Profile-Changed: 1`. Coalesce refreshes for the same current session and discard responses from an earlier login. Treat `/auth/me` as authoritative when it also carries the header. Preserve the offline queue through outages and context refresh. Invalidate profile-scoped data when the active profile changes and keep queued work tied to its original owner. Never assign an organisation to an existing queued action based on fallback.
- Use the existing sign-in and onboarding screens. If Core falls back to the personal profile while the app is open, show and announce the new organisation once. If a write was stopped by fallback, show a clear retry message and leave unsent work available. At offline startup, keep the last known context for cached views and reconcile it before sending newly profile-scoped traffic when connectivity returns.

**Advantages and trade-offs.** Per-session selection keeps one device’s current workspace independent of another and saves the last explicit choice across sign-ins. Core has one source for profile and role, and revocation takes effect on the next resolution. This adds an account preference, a profile eligibility lookup and short transactions for switching. Transactional provisioning couples Better Auth user inserts to Core identity tables. A failed provisioning write also fails signup, which avoids leaving a customer with an account that cannot resolve an organisation. Gate rollout on real database rollback tests and backfill coverage.

### Option B (Alternative considered) — Keep the active profile only on the account

An account-only preference saves a session column but changes every device’s working organisation when one device switches. Carrying account, org and role directly in a client token would also make role changes and membership removal depend on token refresh. The proposed session pointer gives Core a fresh eligibility check with independent device context. Using the existing Better Auth post-commit hook for all provisioning would reduce database coupling but could leave partially created identities if a later write fails.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Present the fallback or retry message in the existing screen with the organisation name, using the shared native text and status components. Announce the change once via VoiceOver and TalkBack. Expose any retry action as a named button with its busy and disabled state.

### 3.2. Keyboard & Navigation

- Keep focus on the current task during a background context refresh. If a route becomes unavailable, move focus to the existing destination heading or recovery message. Preserve an orderly keyboard path to Retry, with a visible focus indicator. The recovery uses inline feedback and the existing navigation controls.

### 3.3. Visual, Cognitive & Motor

- Use the approved mobile tokens in both themes. Meet `4.5:1` contrast for normal text and `3:1` for large text and applicable control boundaries. Give interactive recovery actions at least `44×44` targets and prefer `48×48` for field-facing actions. Use text to distinguish a successful switch, an interrupted action and a temporary service failure. Respect the device’s Reduce Motion setting and verify enlarged text. [Mobile design system decision](2026-11-28-mobile-ui-component-library.md)

## 4. Verification Plan

- [x] Core passes `npm run type-check`, `npm test` and the migration safety check. Verify the nullable upgrade, preserved existing sessions, foreign keys and resolver query plan on disposable PostgreSQL.
- [x] Verify [C1 coverage and idempotency](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md#4-verification-plan) and atomic signup rollback. Exercise both phone registration entry points with stubbed SMS and exercise email registration. Confirm the first session starts on the personal owner profile.
- [x] Verify independent sessions, returning sign-in after revocation, inactive accounts and organisations, invalid or ended profiles, concurrent profile switches, fallback and membership removal, and refusal of a write when fallback changes the profile.
- [x] Verify cookie and bearer resolution, credential precedence, service-token rotation, IP allowlist enforcement, expiry, fallback headers, no-store behavior, and credential-free resolver logs. Verify the contract against the configured Neon Core target.
- [x] Mobile passes `npm run type-check`, `npm run lint` with zero errors, and `npm test -- --runInBand`. Verify concurrent refresh coalescing, discarding responses from older logins, and retaining queued actions and their original idempotency keys when replay is paused.
- [ ] Verify live Twilio delivery and first-time Google and Apple registration with configured provider credentials.
- [ ] Verify mobile cached startup, reconnect and query-cache refresh on a device. Check the inline states with VoiceOver, TalkBack, hardware keyboard, large text, light and dark appearance, and Reduce Motion.

### Verification evidence

- Core passed 107 tests, including the C1 and Step 2 integration suites on disposable PostgreSQL. An existing session created under migration `0009` retained its credential and expiry across `0010` and selected its personal profile on first resolution. With 2,000 additional synthetic sessions and profiles, the planner used indexed lookups on sessions, profiles and organisations.
- On 2026-11-30 AEST, migration `0010` was applied to the configured Neon Core development database. Both partial indexes were valid and both foreign keys were validated. A locally running Core app against that database created a temporary account using Better Auth. Cookie and bearer resolution returned its account, profile, organisation, role and stored expiry. The resolver accepted the rotation token, rejected invalid credentials, and persisted a fallback without changing expiry. The fixture was removed and C1 verification passed again.
- Mobile passed 65 tests and lint reported zero errors. The hosted API and mobile release are separate rollout steps. The test process enabled `AUTH_REQUIRE_PROFILE` locally. See the [Step 2 rollout instructions](../../tradie-mate-api/src/db/README.md#step-2-session-profile-rollout).

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Approved in chat by Khang Vo on 2026-11-30. The user requested the C1 ADR before implementation. Step 2 rollout depends on approved and verified C1 coverage in the target database. [ADR-0014 C1 identity backfill](2026-11-30-c1-identity-backfill-personal-orgs-profiles.md)
