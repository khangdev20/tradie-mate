# ADR-0011: Fixes to ADR-0010 before running: migration safety, partitioning, business code scope, and an unapproved draft

## Metadata
- **Created:** 2026-11-29
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api` (`src/db/schema/*`, migration `0008`), `tradie-mate-business/db` (schema, seed, migration `0001`), `tradie-mate-business/worker`, `tradie-mate-business/api` (tests), `tradie-mate-business/panel` (types), `scripts/` (one migration-check script)
- **Related spec:** `docs/specs/2026-11-29-database-schema-review.md`
- **Fixes:** ADR-0010 (`2026-11-29-schema-alignment-both-databases.md`). Approve both ADRs together; wherever the two documents disagree, follow this ADR.

---

## 1. Context & Problem to solve

Reviewing ADR-0010 against the repo turned up 7 points that are not right, plus one process matter:

**Process.** The schema code was written **before** ADR-0010 was approved. It all still sits in the working tree, uncommitted and with no generated migration:

| Workspace | File |
|---|---|
| `tradie-mate-api/src/db/schema` | Edited: `customers`, `financials`, `index`, `invoices`, `jobs`, `notifications`, `outbox`, `parts`, `reviews`, `teams`, `webhooks`. New: `audit`, `job-operations`, `job-types`, `org-payments`, `profiles`, `quotes` |
| `tradie-mate-business/db/src` | Edited: `schema/columns`, `custom-domains`, `enquiries`, `event-inbox`, `site-assets`, `sites`, `templates`, `traffic-daily`, `seed/templates` |

Most of the draft matches ADR-0010. A few places go beyond the ADR, for example the 11-digit ABN check on `organisations`. There is also a temporary patch: `mapToDriverValue` changes `'live'` to `'succeeded'` for `site_versions`.

**7 points where ADR-0010 is wrong or missing:**

1. Renaming `tradie_groups` via `drizzle-kit generate` can produce a `DROP TABLE` if the wrong answer is picked in drizzle-kit's rename prompt.
2. A `tradie_groups` compatibility view is unnecessary: grep finds no raw SQL using the old name, only comments and constraint names.
3. `CREATE INDEX CONCURRENTLY` cannot run, because `drizzle-kit migrate` wraps migrations in a transaction.
4. For a partitioned table, Postgres requires the PK and every unique to contain the partition column, contrary to the `unique (org_id, id)` convention. Beyond that, "created 3 months ahead" without a job to keep creating them means every insert fails after 3 months.
5. The line "no code changes" is wrong on the business side: the worker, seed, tests and panel types still use `'live'` for build status.
6. ADR-0010 describes the composite FK wrong. Because `payment_attempts.org_id` is `not null`, the FK `(org_id, invoice_id)` → `invoices (org_id, id)` **is fully checked**. The consequence: an invoice without an `org_id` cannot create any attempt. That is safe, because no code writes to this table before backfill.
7. Dropping `$onUpdate` from `columns.ts` while the trigger is not in the same migration means `updated_at` would no longer be updated.

There is also an unrecorded dependency: a solo tradie has no org until the backfill step. The business service therefore cannot yet accept them.

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): Keep the draft, fix it per the 9 decisions below, then generate the migration

| # | Decision | How applied |
|---|---|---|
| D1 | **Unapproved draft** | Move all working-tree changes to a branch `schema/adr-0010-0011`, not committed to the main branch. Do not run `drizzle-kit generate` until both ADRs are approved. After approval, review the draft per the table in section 2.1 |
| D2 | **Block data-destroying migrations** | Add `scripts/check-migration-safety.mjs`, run in CI on every new `drizzle/*.sql` file. The script fails on `DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN … TYPE`, `SET NOT NULL`, except on a line with a comment `-- allow: ADR-xxxx`. For `0008`, additionally check that there is `ALTER TABLE "tradie_groups" RENAME TO "organisations"` |
| D3 | **Drop the `tradie_groups` view** | Keep only the alias `export const tradieGroups = organisations` in Drizzle. Old constraint names (`tradie_groups_owner_id_tradies_id_fk`, …) are kept so the migration does not have to drop and recreate them |
| D4 | **Index on old tables** | Before migrating, count the rows of the tables getting new indexes on production. Under 1 million rows, use a plain `CREATE INDEX` in the migration. From 1 million rows up, that index moves to `drizzle/post/0008_indexes.sql`, run separately with `psql` outside the transaction, with `IF NOT EXISTS` so it is re-runnable. FKs and checks on old tables are still added as `not valid` |
| D5 | **Partitioned tables** (`audit_log` in both DBs, `traffic_events` in business) | Exempt from the `unique (org_id, id)` convention; the PK is `(id, at)` and the unique is `(org_id, id, at)`, as the draft does. The migration writes SQL by hand: `partition by range (at)`, create the current month's partition and the next 2, **plus a `default` partition** so inserts never fail. A function `ensure_monthly_partitions(table, months_ahead)` is in the migration. The job that calls this function monthly belongs to the first ADR that writes to the table; that ADR must move rows sitting in `default` into the correct partition |
| D6 | **Business code changed within this scope** | The worker writes `'succeeded'` instead of `'live'` for build status. Drop `mapToDriverValue` and the union type `\| 'live'` in `sites.ts`. Fix the seed `templates.ts` and the test `publish.test.ts` to the new columns (`trades` as `text[]`, `price_cents`, `preset_version`). The panel types stay unchanged, because `sites.status` still has `live`. The migration changes the enum with `ALTER TYPE site_build_status RENAME VALUE 'live' TO 'succeeded'`, so existing rows on staging change along without an update |
| D7 | **Fix the FK description** | Replace the line in ADR-0010: the `payment_attempts` composite FK is fully checked immediately; an invoice without an `org_id` accepts no attempt. Add a SQL test for this exact behavior |
| D8 | **`updated_at`** | The `set_updated_at()` function and triggers for every table with `updated_at` (old and new, in both DBs) are in the **same migration** as dropping `$onUpdate` |
| D9 | **Solo-tradie org dependency** | State clearly: until the backfill ADR creates a personal org for every tradie, business only serves tradies that already have a `tradie_groups`/`organisations`. The panel is not yet open to a solo tradie |

#### 2.1. Review the draft after approval

| Item in the draft | Handling |
|---|---|
| ABN check `^[0-9]{11}$` on `organisations` | Keep: store the ABN as 11 digits, the app strips spaces before saving. Add `not valid` so old rows are not re-checked |
| `mapToDriverValue` for `'live'` | Drop (D6) |
| `audit_log` PK `(id, at)` | Keep (D5) |
| `payment_attempts` / `payment_provider_accounts` only for `provider = 'stripe'` | Keep; add a new provider with a migration editing the check, as the spec notes |
| `idempotency_keys` with `org_id not null` | Change to allow null: offline sync and webhooks may not know the org yet. The scope must then contain the account or provider |
| Everything else | Compare each table against the table in ADR-0010 sections 2.2 and 2.3. Where they differ, fix per the ADR or note it in the sign-off section |

**Pros**
- Nothing is wasted of the draft that already matched most of ADR-0010.
- Adds one automatic gate (D2), so next time no migration can drop a table or column unnoticed.
- Partitioned tables cannot break writes, even when the partition-creating job is not yet present.

**Cons / Trade-offs**
- Scope is a bit larger than ADR-0010: it adds business code changes (D6) and a CI script (D2).
- Rows that land in the `default` partition must be moved later; while the table has few rows this is cheap.
- The two ADRs must be read together.

**Risks & Mitigations**

| Risk | Mitigation |
|---|---|
| Someone running `drizzle-kit push` on a shared DB | Allow `push` only on a local DB; staging and production only run `migrate`, and only after D2 passes |
| Counting rows at the wrong time for D4 | Re-count right before migrating production; record the number in the PR |
| Business staging has an unhandled `build_status = 'live'` | `RENAME VALUE` changes those rows along; re-test with `select distinct build_status` |

### Option B (Alternative considered): Delete the draft, rewrite from scratch after approval
- **Why not chosen:** the draft matches most of the ADR and already handles the hard parts correctly (partition PK, composite FK). Rewriting only costs time without reducing risk.

### Option C (Alternative considered): Edit the content of ADR-0010 directly
- **Why not chosen:** the requirement is to record the fixes as a separate ADR, to keep the history of why ADR-0010 was changed.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`: only schema, migrations, seed, tests and one internal worker status value change. No screen changes; the panel types stay unchanged.

---

## 4. Verification Plan
- [ ] `git status` on the main branch is clean; the draft is on branch `schema/adr-0010-0011`.
- [ ] `scripts/check-migration-safety.mjs` fails on a test file containing `DROP TABLE`, passes on the real `0008` and `0001`.
- [ ] `0008` has `RENAME TO "organisations"` and no `DROP`.
- [ ] The D4 row counts are recorded in the PR; each index is in the right place (migration or `post/`).
- [ ] Inserting into `audit_log` with an `at` outside the created months still succeeds (lands in `default`).
- [ ] Inserting `payment_attempts` for an invoice without an `org_id` is rejected by FK; inserting with another org's provider account is also rejected.
- [ ] Updating any row in both DBs changes `updated_at`.
- [ ] After migrating staging, `select distinct build_status from site_versions` no longer has `live`.
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` pass without changing a test. `tradie-mate-business`: type-check and tests of `db`, `api`, `worker` pass.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Approval date:** 2026-11-29
- **Notes / Attached conditions:** Approved on 3 defaults:
  1. Agree to split the schema part to the branch `schema/adr-0010-0011` (D1). Put only the files belonging to ADR-0010/0011 on the branch (schema, migration, meta, README, business seed/test, CI script), **not** gathering out-of-scope changes also mixed into the working tree of the `dev` branch (web, panel, app, packages/ui).
  2. The 1-million-row threshold for splitting indexes (D4): accepted. The DB is currently dev/new, every table is below the threshold so use a plain `CREATE INDEX` in the migration; `CONCURRENTLY` must be removed from the migration file run through `drizzle-kit migrate`.
  3. Accept the scope of business code changes in D6.
- **Facts noted at approval:** migrations `0008`/`0001` were already generated and run in a previous session (ADR-0010). So ADR-0011's job is to **fix the existing migration** to match D1–D9, specifically still to do: remove `CONCURRENTLY` (C3/D4), drop the `tradie_groups` view (D3), clean up `mapToDriverValue`/`| 'live'` in `sites.ts` + the worker writing `'succeeded'` (D6), add `scripts/check-migration-safety.mjs` (D2), ensure a `default` partition for `audit_log`/`traffic_events` (D5). D8 (the `set_updated_at` trigger) is already present.
