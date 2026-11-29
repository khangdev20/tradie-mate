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
- Business only serves tradies that already have `organisations`. The panel will open to solo tradies once a backfill creates their individual org.
- Run `npm run check:migrations` from the root directory to check both migration sets before running `drizzle-kit migrate`.
