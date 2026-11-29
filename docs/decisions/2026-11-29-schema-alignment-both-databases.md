# ADR-0010: Align and create the table schema for both databases (expand only, no read/write code changes yet)

## Metadata
- **Created:** 2026-11-29
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api` (only `src/db/schema/*` and one new migration), `tradie-mate-business/db` (only `src/schema/*` and one new migration). Does **not** touch routes, services, worker, panel, app.
- **Related spec:** `docs/specs/2026-11-29-database-schema-review.md`
- **Depends on:** ADR-0006, ADR-0007, ADR-0009 (all APPROVED)

---

## 1. Context & Problem to solve

The schema review (`docs/specs/2026-11-29-database-schema-review.md`) shows the two databases drifting apart:

- **Business DB** keys every row by `org_id`, has composite key `(org_id, site_id)`, has checks, lowercase enums. But it still lacks columns for the designed screens, and no table holds real data yet.
- **Core DB** keys by `tradie_id`, has no profile or org for a solo tradie, no quotes, expenses, time entries, money ledger, audit log or idempotency key. Enums are uppercase, with `text` columns in place of numbers.

The spec proposes 10 migration steps (C1–C7, B1–B3). Each step includes schema changes plus backfill, switching read code and cleanup. This ADR **does only the first part of all the steps: the "expand" part**. Create enough new tables and columns for both sides, following one shared set of conventions, so that:

1. Both sides agree on names, types and keys **before** any route uses them.
2. Existing code keeps running unchanged: no old column is retyped, dropped or made `not null`.
3. Later ADRs (backfill, read switch, payment flow, insights) only need to use tables that already exist. No ADR has to design its own schema anymore.

**Not in this ADR:** data backfill; creating a personal org per tradie; switching queries to `org_id`; RLS; partitioning old tables (`location_pings`, `analytics_events`, `raw_webhooks`, `outbox`); changing the old tables' uppercase enums; fixing the payment flow (Stripe connected account, ledger); dropping old columns. Each of these needs its own ADR.

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): One ADR, two expand-only migrations, one shared set of conventions

#### 2.1. Shared conventions for both databases

Written into `tradie-mate-api/src/db/README.md` and `tradie-mate-business/db/README.md` (same content):

| Item | Convention |
|---|---|
| Primary key | `uuid`. Ordinary tables: `gen_random_uuid()`. Large append-only tables (`audit_log`, `payment_ledger`, `traffic_events`): UUID v7 generated in the app to insert in order |
| Tenant | Every new table has `org_id uuid not null` and `unique (org_id, id)`. A child table references its parent with a composite FK `(org_id, parent_id)` |
| Worker | The column for who did it uses `profile_id`, never an account id |
| Enum | Lowercase. Use `pgEnum` when the value set is fixed; use `text` + `check` when the value set will grow (`provider`, `method`, `source`) |
| Text | `text` + `check` on length/format, no `varchar(n)`. Phone numbers stored in E.164 |
| Money | `integer` cents for a single amount; `bigint` for totals. A `currency text not null default 'AUD'` next to any amount that could go outside Australia |
| Time | `timestamptz` for a point in time. `date` in the org's time zone for a day |
| JSON | `jsonb` only |
| `updated_at` | A shared `set_updated_at()` trigger, not relying on Drizzle's `$onUpdate` |
| Naming | `<table>_<cols>_idx`, `<table>_<cols>_key`, `<table>_<col>_check`, `<table>_<target>_fk` |
| Between the two DBs | business's `org_id` = core's `organisations.id`. No cross-DB FK; data flows through the outbox/event as in ADR-0007 |

#### 2.2. Core: migration `0008_schema_alignment_expand.sql` (App API)

**Rename the org (settles open question 1).** Rename `tradie_groups` to `organisations` in this migration. Also create a simple `tradie_groups` view (Postgres allows writes through this kind of view) to keep for one release, in case any raw SQL still uses the old name. In Drizzle, `pgTable('organisations', …)` is still exported under the name `tradieGroups` as an alias, so no route has to change. The view will be dropped in the read-switch ADR.

**New columns on old tables.** All allow null or have a default, so old code is unaffected.

| Table | Add |
|---|---|
| `organisations` | `kind` (`personal`, `business`), `timezone text default 'Australia/Brisbane'`, `abn`, `gst_registered boolean default false`, `seat_limit integer` (the text column `max_members` stays until the contract step) |
| `customers`, `jobs`, `invoices`, `reviews`, `payouts`, `payment_events`, `notifications`, `earnings_summaries`, `parts_library_items` | `org_id uuid null` + an index `(org_id, created_at)` or per the table's main query, + `unique (org_id, id)` (null does not violate unique, so it can be added now) |
| `jobs` | `assigned_profile_id`, `job_type_id`, `quoted_minutes`, `callback_of_job_id` |
| `invoices` | `gst_registered_at_issue boolean`, `locked_at timestamptz` |
| `invoice_items` | `gst_cents`, `gst_free boolean default false`, `cost_cents`, `kind` (`labour`, `material`, `call_out`) |
| `reviews` | FK `job_id` → `jobs` added as `not valid` (not yet checking old rows), `check (rating between 1 and 5) not valid`, `source` |
| `raw_webhooks` | `attempts_count integer default 0`, `unique (provider, event_id)`. **Condition:** run a duplicate-count query first; if duplicates remain, split the unique part into the payment ADR |

**New tables.** All empty; no code reads or writes them yet.

| Group | Table | Main columns |
|---|---|---|
| Profile | `profiles` | `org_id`, `account_id` (→ `tradies.id`), `role` (`owner`, `manager`, `tradie`), `display_name`, `phone`, `cost_rate_cents`, `status` (`invited`, `active`, `removed`), `removed_at`. Unique `(org_id, account_id)`, `(org_id, id)` |
| | `profile_document_shares` | `org_id`, `profile_id`, `document_id` (→ `trade_documents`) |
| | `account_busy_times` | `account_id`, `starts_at`, `ends_at`, `source_org_id` (no job detail) |
| Quotes | `quotes`, `quote_items`, `quote_events` | `status`, `total_cents`, `gst_cents`, `valid_until`, `link_token` unique; event `kind`, `at`, `reason` |
| Work | `job_types` | `org_id`, `name`, `repeat_every_days`. Unique `(org_id, name)` |
| | `job_time_entries` | `org_id`, `job_id`, `profile_id`, `kind` (`driving`, `on_site`), `started_at`, `ended_at` |
| | `job_media` | `org_id`, `job_id`, `file_key`, `kind` (`before`, `after`, `receipt`), `show_on_site` |
| | `service_reminders` | `org_id`, `customer_id`, `job_type_id`, `due_on`, `sent_at`, `booked_job_id` |
| Money in/out | `expenses` | `org_id`, `supplier`, `amount_cents`, `gst_cents`, `spent_on date`, `job_id`, `receipt_file` |
| | `payment_provider_accounts` | `org_id`, `provider` (text + check: `stripe`), `external_account_id`, `status`, `capabilities text[]`, `is_default`. Unique `(provider, external_account_id)`, `(org_id, id)` |
| | `payment_attempts` | `org_id`, `invoice_id`, `provider_account_id`, `provider`, `external_id`, `amount_cents`, `currency`, `method`, `status`, `request_id`. Composite FK to `invoices (org_id, id)` and `payment_provider_accounts (org_id, id)`. Unique `(provider, external_id)`. Partial unique `(invoice_id) where status in ('created','processing')` |
| | `payment_ledger` | `org_id`, `kind` (`charge`, `refund`, `dispute`, `dispute_won`, `cash`, `adjustment`), signed `amount_cents`, `gst_cents`, `fee_cents`, `currency`, `provider`, `external_id`, `attempt_id`, `invoice_id`, `recorded_by_profile_id`, `request_id`, `provider_data jsonb`. Unique `(provider, external_id)`. No update/delete privilege granted |
| | `invoice_revisions` | `org_id`, `invoice_id`, `revision`, `snapshot jsonb`, `business_name`, `abn`, `gst_registered`, `sent_at`. Unique `(invoice_id, revision)` |
| | `reconciliation_issues` | `org_id`, `provider`, `external_id`, `kind`, `detail jsonb`, `raised_at`, `resolved_at`, `resolved_by_profile_id` |
| TradieMate sales | `purchases` | `org_id`, `kind` (`template`), `item_id`, `amount_cents`, `gst_cents`, `provider`, `external_id`, `refunded_at` |
| | `org_subscriptions` | `org_id` unique, `plan`, `seats`, `provider`, `external_id`, `status`, `current_period_end` |
| Audit | `audit_log` | `at`, `org_id`, `account_id`, `profile_id`, `action`, `entity`, `entity_id`, `changes jsonb`, `request_id`, `source`, `ip_hash`. Partitioned by month on `at`, created 3 months ahead. Only insert/select granted |
| | `idempotency_keys` | `scope`, `key`, `request_hash`, `status`, `response jsonb`, `created_at`, `expires_at`. Unique `(scope, key)` |

Plus: a `set_updated_at()` function attached to every new table with `updated_at`; a trigger blocking update/delete on `audit_log` and `payment_ledger`. **Not yet** a trigger blocking backward status changes on `invoices`, because current code may be moving it backward; that is left to the payment ADR.

#### 2.3. Business: migration `0001_schema_alignment.sql` (Business API)

The business DB has no real data yet (ADR-0009), so here it is changed directly, with no need for the expand/contract steps.

| Table | Change |
|---|---|
| `sites` | Drop `unique(org_id)` (one site per org is still enforced as a rule in the app). Add a `check` for slug (lowercase, 3–63 chars, letters/numbers/hyphens), `draft_revision integer default 0`, statuses `suspended`, `archived` |
| `site_versions` | Build statuses: `queued`, `building`, `succeeded`, `failed`. Add `queued_at`, `built_at`, `published_at`, `published_by_profile_id` |
| `site_assets` | `kind` becomes an enum (`photo`, `logo`, `document`). Add `alt_text`, `content_type`, `sha256` (unique per site), `deleted_at` |
| `custom_domains` | `check (hostname = lower(hostname))`. Add `verification_token`, `last_checked_at`, `verified_at`, `error_code`, `ssl_status`, `apple_pay_registered_at`, `is_primary`, status `removed`. The hostname unique counts only on still-active domains |
| `enquiries` | Status becomes an enum (`new`, `replied`, `quoted`, `booked`, `closed`, `spam`). Add `email`, `preferred_time`, `source`, `page_path`, `customer_id`, `replied_at`, `closed_reason`, `redacted_at`. Index `(org_id, status, created_at desc)` |
| `traffic_daily` | Add `page_views`, `unique_visitors`, `quote_requests`, `bookings`, `paid_online_cents`. `source` becomes text + check with a value `other`. `day` is understood as the day in the org's local time |
| `event_inbox` | Add `received_at`, `applied_at`, `error` |
| `templates` | Add `price_cents`, `currency`, tier `premium`, `preset_version`, `sort_order`. `trades` changes from jsonb to `text[]`, with a GIN index |
| New tables | `site_slugs`, `enquiry_photos`, `domain_checks`, `traffic_events` (partitioned by month), `org_daily_facts` (key `(org_id, day, job_type_id)`), `digest_sends`, `audit_log`, `idempotency_keys` (same definitions as core). `site_activity_log` is a view reading from `audit_log` |
| Shared | `set_updated_at()` on every table; drop `$onUpdate` in `columns.ts` |

**Pros**
- One review for all the names, types and keys of both sides. Later ADRs no longer have to re-argue schema.
- No risk to existing users: core is only added to, nothing changes meaning.
- The panel and business API can write types and contracts straight from the real tables.

**Cons / Trade-offs**
- Many core tables will be empty for a while. If a design is wrong it can still be changed freely until the first code writes to it, but remember they are not in use yet.
- The core migration is large: around 20 new tables and new columns on 10 tables.
- Renaming `tradie_groups` with a temporary view adds one more thing to clean up later.

**Risks & Mitigations**

| Risk | Mitigation |
|---|---|
| Migration locking a large table | Create indexes `concurrently` (split out of the transaction); add FK/check as `not valid`; no backfill |
| `unique (provider, event_id)` failing due to duplicate data | Count duplicates first; if duplicates remain, drop this part from the migration |
| Old code reading the name `tradie_groups` via raw SQL | A temporary view; grep `tradie_groups` across the whole repo before merge |
| An empty table read as "feature done" | Each table has a comment `-- ADR-0010: expand only, no reader yet` |

### Option B (Alternative considered): Each step C1–C7 / B1–B3 creates its tables when its turn comes
- **Why not chosen:** each ADR would decide its own schema, easily drifting from conventions between the two sides. This very convention drift is what the review had to point out. Splitting expand out first also lets panel and app code be written in parallel.

### Option C (Alternative considered): Do the backfill and read switch in the same ADR
- **Why not chosen:** touches real data and every core route at once, high risk and hard to approve. This request is only to align and create the schema.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`: the ADR only adds tables and columns. No screen, route or user behavior changes.

---

## 4. Verification Plan
- [ ] `drizzle-kit generate` in both workspaces produces exactly one new migration; hand edits only for partition, trigger, view and `concurrently`.
- [ ] Run the migration on an empty database on both sides, then `drizzle-kit check` reports no drift.
- [ ] Run the core migration on a staging copy: row counts on all old tables unchanged; migration time recorded.
- [ ] `tradie-mate-api`: `npm run type-check` and `npm test` pass **without changing any test**. This is proof that old code is unaffected.
- [ ] `tradie-mate-business`: type-check, tests of `db`, `api`, `worker` pass.
- [ ] Check by SQL: inserting `payment_attempts` with a `provider_account_id` belonging to another org is rejected by FK; inserting two `created` attempts for the same invoice is rejected; update/delete on `audit_log` is rejected.
- [ ] Grep `tradie_groups` in the repo: only the schema alias and the migration remain.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Approval date:** 2026-11-29
- **Notes / Attached conditions:** Approved on 3 default proposals:
  1. Rename `tradie_groups` to `organisations`, with a temporary view; condition: this migration does **not** rename any column of the table (the view can only be writable while columns stay unchanged).
  2. Keep `tradies` as the account table, no rename at this step.
  3. The profile roles are `owner`, `manager`, `tradie`; the backfill step (later ADR) maps from `OWNER`, `ADMIN`, `MEMBER`.
- **Moved to a later ADR (noted at approval):** the order of deletion/anonymization of data when an `account.deleted` event arrives (an account with many profiles across many orgs: old jobs of another org must be kept, anonymized, not deleted per account) — belongs to the data-deletion ADR, not in this expand-only one.
