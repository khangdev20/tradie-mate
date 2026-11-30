# Database schema conventions

| Item | Convention |
|---|---|
| Primary key | `uuid`. Regular tables: `gen_random_uuid()`. Large append-only tables (`audit_log`, `payment_ledger`, `traffic_events`): UUID v7 generated in the app to insert in order |
| Tenant | Every new table has `org_id uuid not null` and `unique (org_id, id)`. Child tables reference the parent with a composite FK `(org_id, parent_id)` |
| Actor | The "who did it" column uses `profile_id`, never an account id |
| Enum | Lowercase. Use `pgEnum` when the value set is fixed; use `text` + `check` when the value set will grow over time (`provider`, `method`, `source`) |
| Text | `text` + `check` for length/format, not `varchar(n)`. Phone numbers are stored in E.164 format |
| Money | `integer` cents for a single amount; `bigint` for totals. Include `currency text not null default 'AUD'` next to amounts that may go outside Australia |
| Time | `timestamptz` for a point in time. `date` in the org's timezone for dates |
| JSON | `jsonb` only |
| `updated_at` | A shared `set_updated_at()` trigger, not Drizzle's `$onUpdate` |
| Naming | `<table>_<cols>_idx`, `<table>_<cols>_key`, `<table>_<col>_check`, `<table>_<target>_fk` |
| Between the two DBs | The business `org_id` = the core `organisations.id`. No cross-DB FKs; data flows through an outbox/event as in ADR-0007 |

## Exceptions and implementation per ADR-0011

- For `audit_log` and `traffic_events`, the primary key and the per-org unique key include the timestamp column used for partitioning (`at` or `occurred_at`). The migration creates partitions for the current month, the next two months, and a `default` partition. A later partition-creation job must first move rows that fall within the time range out of `default`.
- `idempotency_keys.org_id` may be null when the org cannot yet be determined. In that case, `scope` must contain an account or provider identifier.
- The `payment_attempts` FK requires the invoice and the payment account to belong to the same org. An invoice with a null `org_id` cannot yet receive a payment attempt.
- C1 provisions personal organisations for solo tradies. Panel access follows the later auth rollout.

## C1 identity backfill rollout

Run these commands from `tradie-mate-api` with `DIRECT_DATABASE_URL` set to the target Core database. The [C1 decision](../../../docs/decisions/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md) defines the rollout gate for Step 2.

1. Deploy the C1 legacy team and entitlement selectors to every Core API and worker. Confirm ADR-0010 and ADR-0011 are applied, then run `npm run db:backfill:c1 -- --dry-run` to get the table counts and a limited sample of conflict identifiers.
2. On targets with at least one million `organisations` rows, run `psql "$DIRECT_DATABASE_URL" -P pager=off -v ON_ERROR_STOP=1 -f drizzle/post/0009_c1_identity_backfill_indexes.sql` outside a transaction before `npm run db:migrate`. For smaller tables, the migration creates the index.
3. Run `npm run db:backfill:c1 -- --apply` off peak. Rerun it after an interruption to continue from the last committed checkpoint. Use `--batch-size` to reduce the default batch size of 5,000 when needed. `--apply --restart` clears the checkpoints and rescans the data.
4. Run `npm run db:backfill:c1 -- --verify` and record the result for the target. Resolve access conflicts and verify again before enabling the Step 2 read switch. Review incomplete auth identities against the onboarding recovery path in ADR-0013.

For the opt-in PostgreSQL integration tests, migrate a disposable loopback database with role `c1_test`. Set `C1_TEST_DATABASE_URL` and `DATABASE_URL` to its URL and run `AUTH_DEV_MOCK=0 npm test`.
- Run `npm run check:migrations` from the root directory to check both migration sets before running `drizzle-kit migrate`.

## Step 2 session profile rollout

1. Reconcile C1 on the target. Apply migration `0010` with `npm run db:migrate` before deploying the Step 2 API.
2. Run `psql "$DIRECT_DATABASE_URL" -P pager=off -v ON_ERROR_STOP=1 -f drizzle/post/0010_active_session_profile_validation.sql` outside a transaction. The script creates any indexes deferred by the one-million-row threshold, checks that both indexes are valid, and validates both foreign keys.
3. Verify a real session through `/auth/me` and `/internal/sessions/resolve`. Set `AUTH_REQUIRE_PROFILE=1` on Core after verifying the target. This makes the ordinary protected guard require a profile. The dedicated session endpoints already require one. Keep `AUTH_DEV_MOCK=0` for profile-required verification.
4. Roll out the mobile build after the Core endpoints are available. Set `AUTH_REQUIRE_PROFILE=0` if the ordinary protected guard needs to return to account-only authorization. Keep the additive schema and triggers in place.

The disposable integration database must also run the post-migration script. The opt-in tests exercise both the C1 backfill and the Step 2 session contract.
