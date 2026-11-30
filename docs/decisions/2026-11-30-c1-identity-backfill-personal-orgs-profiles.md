# ADR-0014: Backfill personal organisations and profiles (C1)

## Metadata

- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api`, the Core database, legacy team selectors and Core-to-Business entitlement routing
- **Related specs:** [Schema review, account, profile and org rules](../specs/2026-11-29-database-schema-review.md#product-rules-the-schema-must-hold) · [Auth flow, build order](../specs/2026-11-30-auth-flow.md#build-order-and-acceptance)
- **Related decisions:** [ADR-0007 entitlement routing](2026-11-28-core-outbox-and-internal-entitlements-api.md) · [ADR-0010 schema alignment](2026-11-29-schema-alignment-both-databases.md) · [ADR-0011 migration safety](2026-11-29-schema-alignment-fixes.md) · [ADR-0013 session profiles](2026-11-30-auth-step-2-session-profiles.md)

## 1. Context & Problem to Solve

ADR-0010 renamed `tradie_groups` to `organisations` and added `organisations.kind` and `profiles`. Existing accounts and teams need identity rows before Step 2 can resolve a session to the correct account, profile, organisation and role. Legacy accounts live in `tradies`, linked to Better Auth via `auth_user_id`. Legacy group membership lives in `tradie_group_members`. The production row counts, profile coverage and outstanding data conflicts still need to be measured.

The legacy team routes and `OutboxService.findOwnedOrgId` look up an organisation by owner ID alone. Creating a personal org for an existing team owner would make those lookups ambiguous and could redirect invitations, assignments or entitlement events. C1 has to protect that routing before the first personal org is created. C2 covers customer, job and invoice tenancy. ADR-0013 covers session fields and profile-aware reads.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Preserve existing business IDs and backfill personal identities alongside them

**Protect legacy routing before writing identity rows**

- Restrict legacy team lookups and account-to-Business entitlement event routing to non-personal organisations, including existing `kind IS NULL` groups. Apply the predicate to the team reads, first-group creation and job-assignment lookups, and to the membership join where applicable. New groups created by the legacy team flow use `kind = 'business'`. Explicit lookups of an existing business ID keep resolving to the same org. Deploy the compatibility changes to every running API and worker that uses these lookups before any migration or job starts creating personal orgs.
- Preserve existing organisation IDs and classifications, including single-owner legacy groups and active or inactive businesses. Reuse an existing personal org only when it is explicitly marked `kind = 'personal'` for this owner. An account that owns a legacy team still gets a separate personal org. C1 keeps customer and job assignments, payments, subscriptions and Business data on their present paths and emits no entitlement events for the backfill.
- Make legacy invite acceptance a single transaction for claiming a pending, unexpired invite and writing its membership. The membership mirror runs in that transaction. Keep the existing route contract. Pending invitations confer no profile, and an invite marked accepted cannot identify an account on its own. Step 4 owns the new invite and identity-proof flow.

**Provision one personal organisation and owner profile**

- Preflight duplicate personal orgs and add a partial unique index on `organisations(owner_id) WHERE kind = 'personal'`. Reuse the unique `profiles(org_id, account_id)` constraint. After checking target row counts, use ADR-0011 D4 to choose an index inside the migration or a concurrent index in `drizzle/post/` run separately from the Drizzle transaction. Confirm the index is valid before enabling any writer that depends on it. [PostgreSQL partial indexes](https://www.postgresql.org/docs/16/indexes-partial.html)
- Add a shared, idempotent Core function that takes `tradies.id` and returns the personal org and owner profile IDs. Create the org and profile atomically using the two unique keys. Use the account’s display or business name when available and a stable neutral label otherwise. Keep phone and email out of fallback names and leave newly backfilled customer-facing phone and cost-rate fields empty. Preserve existing org names and profile details. Flag an existing personal org or owner profile that cannot serve as a fallback for an active account. [PostgreSQL upsert behavior](https://www.postgresql.org/docs/16/sql-insert.html#SQL-ON-CONFLICT)
- Call the function from an `AFTER INSERT` trigger on `tradies` before starting the scan. This covers accounts inserted by sign-in, onboarding, import or seeding during the rollout. When ADR-0013 later inserts a `tradies` row from the Better Auth `user` trigger, it reaches the same provisioning function in that transaction. A write failure rolls back the new account’s Core identity rows. Accounts created outside a verified sign-in stay subject to the ordinary Better Auth and account checks. [PostgreSQL trigger behavior](https://www.postgresql.org/docs/16/trigger-definition.html)
- Create the identity rows for existing `tradies` accounts, including accounts that are inactive. Account activity remains an independent access check. Report Better Auth users without a matching `tradies` row and incomplete local or imported identities. Resolve any live login inconsistencies or document their recovery path before rollout. Match accounts by their stored auth user ID.

**Translate current team membership and keep it in sync**

- Use `organisations.owner_id` as the authoritative owner, including for a group whose legacy membership roster omits its owner. Map consistent legacy roles as approved in ADR-0010, with `OWNER` → `owner`, `ADMIN` → `manager`, and `MEMBER` → `tradie`. Compare existing profiles with the source and report conflicts for review. A non-owner marked `OWNER`, a conflicting role on an existing profile, or a removed profile with a current legacy membership requires explicit reconciliation. The backfill will not silently elevate a role or reactivate a removed profile. Inactive orgs retain identity history and are excluded by Step 2’s eligibility check.
- Install a temporary transactional mirror on legacy membership insert, role change and delete. Mirror owner inserts and ownership changes for legacy orgs. The shared personal provisioning function owns personal profiles. A confirmed legacy removal ends the corresponding profile with `status = removed` and `removed_at` and retains its ID for history. Keep the owner profile driven by `owner_id` when a duplicate owner membership row is removed. An authorised new membership can reactivate a previous membership within the same org through the live write path.
- Use the same mapping and per-org serialization in the mirror and backfill. Re-read the committed source membership within the serialized write, including when a scan page was collected before a removal. This prevents a stale batch from recreating access. Keep one-way mirroring in place until the new team writers take over in Step 4. Transfer authority and remove the mirror in that rollout.

**Run a resumable backfill and verify the handoff**

1. Confirm ADR-0010 and ADR-0011 are applied. Count source rows, inspect duplicate personal owners, and dry-run the role and eligibility checks. Report counts and only the internal identifiers needed to fix exceptions. Keep the restricted report outside customer data, payment reconciliation and auth logs.
2. Verify all legacy processes run the compatibility selectors. Apply the index, shared function and live mirrors. Confirm a new account and a new legacy group write their profiles before bulk work starts.
3. Process existing accounts and legacy organisations or memberships in off-peak keyset batches, starting around 5,000 source rows and reducing the size if locks or latency rise. Track each phase’s last committed key, version, counters and state in a small Core migration checkpoint table. This proposed operational table carries no tenant content. Write each checkpoint in the same transaction as its batch and serialize runs of the same migration. A retry reruns the last uncommitted batch safely. Keep external calls out of these transactions.
4. Reconcile against the live source after the scan, including writes made during the run. Require zero eligible accounts without exactly one active personal org and owner profile, zero active grants on legacy orgs inconsistent with reconciled ownership and membership, and zero unresolved conflicts that affect access. Record the result per target environment. Only then is C1 ready for the Step 2 read switch.
5. If a release must stop, pause the job at the last committed checkpoint and keep the compatible readers and durable identity rows. Correct issues and resume. If a live mirror must be disabled, hold Step 2 rollout and rerun reconciliation before relying on the profiles.

**Advantages and trade-offs.** A staged rollout preserves existing team, billing and event routing while giving Core the identities Step 2 needs. Keeping a separate personal org means some owners will have two profiles. The temporary mirrors add database work to legacy writes and require an explicit removal in Step 4. Atomic provisioning, narrow batch transactions and a final consistency check reduce the chance of duplicate or stale access.

### Option B (Alternative considered) — Reclassify legacy one-owner groups as personal

Reusing a team’s org would reduce the number of rows, but team size does not establish whether it is a personal workspace. A one-member business may already have invitations, entitlements or a site tied to that ID. Preserving its current classification makes the migration independent of those data and routing decisions.

### Option C (Alternative considered) — Run a one-time backfill with existing writers in place

A script alone would be simpler to deploy. Account creation and membership changes during and after the scan would leave some profiles missing or current roles out of sync. Capturing live writes before the scan gives Step 2 a verifiable handoff.

## 3. Pre-Decision Human Accessibility & UX Audit

N/A — Backend and data migration. The legacy team and onboarding flows use their current screens and API contracts. Verify the migration preserves their normal success, error and empty states. ADR-0013 covers the mobile experience when profile context becomes visible.

## 4. Verification Plan

- [x] Run Core `npm run type-check`, `npm test` and the migration safety check. Apply the migration to a disposable representative PostgreSQL database. Verify the unique index, D4 placement, checkpoints, expected query plans and rollback on provisioning failure.
- [x] Seed a solo account, an owner of an existing business, an existing explicitly personal org, a second team membership, inactive accounts and orgs, duplicate candidates, contradictory roles, and pending or incomplete invite data. Verify exact coverage, expected errors or reports, stable IDs and unchanged legacy tenant data.
- [x] Verify legacy team reads, create and invite flows, assignment and entitlement routing keep the expected group IDs after personal orgs are present. Concurrent attempts to use the same legacy invite can commit at most one acceptance and membership.
- [x] Run the backfill twice, interrupt and resume mid-batch, and exercise simultaneous account creation, team member addition, role change and removal. Verify a stale scan cannot restore a removed profile and the second run creates no duplicate rows.
- [x] Run read-only preflight on the Core database configured in `tradie-mate-api/.env` and record the row counts and conflicts.
- [x] Reconcile the configured Neon Core target. Record preflight counts, completed checkpoints, conflicts and final coverage before enabling ADR-0013 on this target.

Core passed 101 tests including the opt-in PostgreSQL suite. Disposable PostgreSQL verified both index paths, rollback on duplicates and provisioning failure, and checkpoint recovery after an interrupted batch.

### Configured Core target verification

On 2026-11-30 AEST, the initial read-only preflight against the Neon Core database configured by `DIRECT_DATABASE_URL` returned zero accounts, organisations (personal and legacy), legacy memberships, and profiles. `--verify` stopped at the migration 0009 readiness check because its checkpoint table, index, and triggers were missing.

The rollout preflight confirmed the configured development target had zero Better Auth users and no other client connections at the time of the check. The Drizzle ledger matched migrations `0000` through `0008`, and the migration safety check passed. `npm run db:migrate` applied `0009` with the in-transaction index path. The resulting ledger contains the exact `0009` hash and timestamp.

`--apply` and a separate `--verify` both exited successfully. The `accounts`, `owners`, and `memberships` checkpoints all completed and processed zero rows. Final counts remained zero across the source and profile tables, and the verifier reported zero issues. This confirms migration and reconciliation on the configured empty target. The earlier disposable-database tests cover populated data.

Repeat the [C1 rollout and verification](../../tradie-mate-api/src/db/README.md#c1-identity-backfill-rollout) independently on any other target before enabling its Step 2 read switch.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Approved in chat with a request to implement the C1 backfill.
