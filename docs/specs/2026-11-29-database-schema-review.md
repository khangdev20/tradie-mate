# TradieMate: database schema review

Nov 29, 2026 · @Khang Vo

## Summary

The business database is in good shape for the init: every table carries `org_id`, child tables use composite foreign keys so one org can never point at another org's rows, and checks guard counts and storage keys. The real risks are in the core database the panel reads from: it is keyed by tradie, not by business; it has no quotes table; and it cannot yet answer the profit and crew insights. The business database is still empty, so its fixes cost almost nothing if they land before real sites exist.

Read from the repository on 29 Nov 2026: `tradie-mate-business/db/src/schema` (9 tables, migration `0000_business_init`) and `tradie-mate-api/src/db/schema` (41 tables, migrations up to `0007_business_outbox`).

**Which API each change touches.** Every table in this doc has an Affects column:

| Value | Means | Code that changes |
| --- | --- | --- |
| App API | Core database and `tradie-mate-api`, which the mobile app and the official site use | Migrations, routes and services in `tradie-mate-api` |
| Business API | Business database and `tradie-mate-business` | `api`, `worker`, `panel` and `sites` in `tradie-mate-business` |
| Both | A core change the business side reads through the internal API or core events, or one rule both databases follow | Both repos, core first so the business side never waits on a missing field |

Migration steps C1 to C7 run in the App API, B1 to B3 in the Business API.

| # | Problem | Where | Affects | Impact | Fix cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Core data is owned by a tradie (`tradie_id`), the panel works per business (`org_id`) | Core: customers, jobs, invoices, reviews and about 20 more | Both | Crew screens, shared customers and per-seat plans cannot work | High, needs expand and backfill |
| 2 | No quotes table | Core | Both | The Quotes screen and win-rate insights have no data | Medium |
| 3 | Profit and crew insights have no inputs: no line cost, no expenses, no time per person, no call-back flag | Core: jobs, invoice\_items | App API | Insights Money and Crew tabs show nothing real | Medium |
| 4 | High-volume tables grow forever, unpartitioned | Core: location\_pings, analytics\_events, raw\_webhooks, outbox. Business: event\_inbox, the coming traffic events | Both | Slow queries and big bills within a year of real use | Medium |
| 5 | Tenancy is enforced only in application code | Both | Both | One missed `where org_id` leaks another business's data | Low to medium |
| 6 | One site per org is a hard unique constraint; a slug change breaks every link | Business: sites | Business API | Blocks multi-trade businesses and renames | Low now, high later |
| 7 | Several fields the screens already show have no column | Business: enquiries, custom\_domains, site\_assets | Business API | API work stalls on missing data | Low now |
| 8 | Mixed conventions: upper and lower case enums, `text` statuses, `json` and `jsonb`, `varchar(n)` and `text`, a member limit stored as text | Both | Both | Bugs at the edges and slower reviews | Low |

## Product rules the schema must hold

The app works on its own; the website is an add-on a tradie turns on to show their business to customers. A sign-in is never tied to one business: one **account** (the person) holds several **profiles**, and each profile is that person's place in one **org** (a business). Every tradie gets their own org and an owner profile at first sign-in, so working solo, adding a website, hiring, or also working for someone else never moves data.

![One person, one sign-in, a profile for each place they work](images/2026-11-29-database-schema-review-profiles.png)

**Three levels**

| Level | Is | Owns |
| --- | --- | --- |
| Account | The person and their sign-in | Name, sign-in methods, personal licences and cards, a private calendar of busy times, notification settings per device |
| Profile | That person's place in one org | Role (owner, manager, tradie), display name and phone customers see, cost rate, availability for that org, which of their licences that org may see |
| Org | A business, even a business of one | Customers, jobs, quotes, invoices, expenses, reviews, the website, the Stripe account, the plan and seats |

![One org from day one: solo, with a website, or with a crew](images/2026-11-29-database-schema-review-org-routing.png)

**Rules**

| Rule | Affects | What the schema does |
| --- | --- | --- |
| The app works without the business service | Both | Core never reads the business database and never waits for it. If the business service is down or never used, every app screen still works. Only the business service depends on core |
| An account is never tied to one org | Both | Sign-in belongs to the account. The session carries the active `profile_id`, which gives the org and the role. The app shows a profile switcher only when the account has more than one profile |
| Every row belongs to an org, and records who acted | Both | Business data has `org_id`. Where it matters who did the work, the row also has `profile_id` (assigned to, sent by, done by), never the account id |
| Profiles keep work apart | App API | Dave's Plumbing sees only what Minh does under its profile. Minh's own org stays private; for scheduling, Dave's Plumbing sees only busy or free for his other time |
| The person's documents are shared, not copied | Both | A licence belongs to the account. Each profile chooses which documents its org may see; the badge on that org's website comes from what is shared |
| Every website action lands in the right org | Both | Enquiries, bookings, payments, tracking views and reviews look up the org from the hostname or slug and save with that `org_id`. The visitor can never choose the org. A job made from an enquiry is created in core in the same org |
| Solo work goes to the owner, crew work to the business | App API | In a one-profile org the owner gets every notification. In a crew org new enquiries go to owners and managers; once assigned, the job's updates go to that profile. Notifications are labelled with the profile they belong to |
| Growing from solo to a crew keeps everything | App API | Inviting the first worker adds a profile to the same org. Nothing moves, because every row was keyed by `org_id` from the start |
| Leaving a business keeps both sides whole | App API | The member's profile is ended, not deleted, so past jobs still show who did them. The account keeps its other profiles and its documents |
| Deleting an account keeps other orgs' records | Both | `account.deleted` runs in order: end every profile; in orgs the account did not own, keep jobs, invoices and ledger rows and show the person as "Former team member"; delete the account's sign-in, documents and busy times; in the personal org, redact personal details now and delete money records only after the 7-year retention. An owner of an org with other members must hand it over or close it before deleting |

This is why accounts, profiles and orgs (C1) and the org key (C2) come before everything else in the migration order.

**Knock-on changes outside the database:** the business session in `@tradiemate/auth` gains `profileId` next to `orgId` and `role`; the app adds a profile switcher and labels notifications by profile; documents move from the tradie to the account, with a share row per profile.

## Current schema at a glance

The two databases disagree on who owns a row. Business rows belong to an org; core rows mostly belong to one tradie, with `tradie_groups` sitting beside them as the org.

![Business is keyed by org; most of core is still keyed by tradie](images/2026-11-29-database-schema-review-schema-map.png)

Every business table except `templates` repeats `org_id` and points at its site with a composite key `(org_id, site_id)`. That is the right pattern and should be copied into core.

## Business database, table by table

No real site exists yet, so every change here is a plain new migration with no backfill. Doing them now costs a day; doing them after launch costs a data migration each.

| Table | Affects | What is there | What is wrong or missing | Change |
| --- | --- | --- | --- | --- |
| `sites` | Business API | `org_id`, global unique `slug`, `template_id`, `draft` as jsonb, `published_version_id`, `status` draft or live | `unique(org_id)` hard-codes one site per org. The slug has no format check and no history, so a rename breaks every link. `template_id` is stored twice, in the column and inside `draft`. Two managers saving the draft overwrite each other. No state for a lapsed add-on | Keep one-per-org as an app rule, not a constraint. Add a slug check (lowercase, 3 to 63 characters, letters, digits and hyphens) and a `site_slugs` history table for redirects. Add `draft_revision` for save conflicts. Make `template_id` the only source and drop it from the stored draft. Add statuses `suspended` and `archived` |
| `site_versions` | Business API | Full document per publish, `build_status`, `r2_prefix`, `build_error` | Build status `live` mixes build and publish. No timestamps for queued, built or published, and no record of who published. Old versions are never removed | Rename the status values to queued, building, succeeded, failed. Add `queued_at`, `built_at`, `published_at`, `published_by`. Keep the last 20 versions per site and their R2 builds; delete older ones nightly |
| `site_assets` | Business API | R2 key with a prefix check, size, width, height | `kind` is free text. No alt text, so published images cannot meet WCAG. No content type or checksum, so the same photo uploads twice. No clean-up for files no version uses | `kind` as an enum (photo, logo, document). Add `alt_text`, `content_type`, `sha256` with a unique per site, `deleted_at`. A weekly job removes unreferenced files |
| `custom_domains` | Business API | Unique hostname, status, Cloudflare id | Hostname not normalised, so `Daves.com.au` and `daves.com.au` can both exist. Nothing records the TXT token, check times, the error shown to the tradie, the SSL state or the Stripe Apple Pay registration. No `removed` status | Check `hostname = lower(hostname)`. Add `verification_token`, `last_checked_at`, `verified_at`, `error_code`, `ssl_status`, `apple_pay_registered_at`, `is_primary`. Add a `removed` status and a unique index on active hostnames only |
| `enquiries` | Business API | Name, phone, message, status as text, `job_id` | Status is free text. No email, preferred time, photos, page or source, all shown on the Enquiries screen. No way to delete personal details on request (Privacy Act 1988). No index for the inbox query | Status enum (new, replied, quoted, booked, closed, spam). Add `email`, `preferred_time`, `source`, `page_path`, `customer_id`, `replied_at`, `closed_reason`, `redacted_at`. Child table `enquiry_photos`. Index `(org_id, status, created_at desc)` |
| `traffic_daily` | Business API | Counts per day and source | The day has no stated time zone. Missing the measures the Traffic and Insights screens show: page views, unique visitors, quote requests apart from bookings, paid online. `source` is unbounded text | Define `day` as the org's local date (Australia/Brisbane by default, stored on the org). Add `page_views`, `unique_visitors`, `quote_requests`, `bookings`, `paid_online_cents`. Source as an enum with an `other` value |
| `entitlements_cache` | Business API | One row per org, version, flags, fetched at | Fine for now. Flags will grow by one key per bought template | No change. Add a `stale_at` column only if the hourly sweep needs it |
| `event_inbox` | Business API | Event id, type, version, payload | Grows forever. No record of whether the event was applied or failed | Add `received_at`, `applied_at`, `error`. Delete applied rows after 90 days |
| `templates` | Business API | Text id, trades as jsonb, tier free or paid, Stripe price id, preset | The spec has a A$19 premium tier and shows prices; neither is stored. Changing a preset gives no way to tell which version a site copied. Trades in jsonb cannot be indexed simply | Add `price_cents`, `currency`, tier value `premium`, `preset_version`, `sort_order`. Trades as `text[]` with a GIN index |

**Across all business tables (Business API)**

- `updated_at` is set by Drizzle's `$onUpdate`, so a raw SQL update leaves it stale. Use a database trigger.
- Tenancy relies on every query adding `org_id`. Turn on Postgres row-level security with `org_id = current_setting('app.org_id')::uuid`, and set it per request in the session plugin.
- Make `sites_published_version_fk` deferrable, so a publish can insert the version and point the site at it in one transaction.

## Core tables the panel depends on

Core was built for one tradie with a phone. The panel needs a business with a crew, so the tenant key, the crew model and the money detail all need to grow. These changes touch live data, so each one goes expand, backfill, switch reads, then contract.

| Area | Affects | Today | Gap | Change |
| --- | --- | --- | --- | --- |
| The org | Both | `tradie_groups` with `owner_id`, `max_members` stored as text `'5'`, `stripe_subscription_id` | Not every tradie has a group, so `org_id` has nothing to point at for solo tradies. The member limit as text cannot be compared | Rename to `organisations` (ADR-0007 already plans this). Create one for every tradie, solo included. Add `timezone` (default Australia/Brisbane), `abn`, `seat_limit integer`. Drop the text column after backfill |
| Profiles (members today) | Both | `tradie_group_members` with roles OWNER, ADMIN, MEMBER | The contracts and the panel use owner, manager, tradie. Nothing stores a person's cost rate, so labour cost cannot be worked out | Turn members into profiles: one row per account per org, with role owner, manager or tradie, display name, customer-facing phone, document shares and availability. Every account gets a personal org and an owner profile. Add `cost_rate_cents`, `status` (invited, active, removed), `removed_at` |
| Tenant key | Both | `tradie_id` on customers, jobs, invoices, reviews, documents, payouts and about 20 more | A crew member's job belongs to them, not the business. The owner cannot see it, and customers are not shared | Add `org_id` to every tenant table, backfill from the owner's organisation, index `(org_id, …)` the same way `tradie_id` is indexed today, and switch queries. Keep `tradie_id` only as a profile id where it means the profile that did the work |
| Jobs | App API | One `tradie_id`, free-text `job_type`, `started_at` and `completed_at` only, photos as a URL array, parts as `json` | No assignee apart from the creator. Job type cannot be grouped. Driving and on-site time per person cannot be counted. No way to mark a call-back | Add `assigned_member_id`, `job_type_id` (a per-org list), `quoted_minutes`, `callback_of_job_id`. New `job_time_entries` (member, kind driving or on site, start, end). `parts_needed` to `jsonb`. Photos to a `job_media` table |
| Quotes | Both | None, outside the marketplace | The Quotes screen and the win-rate insight have nothing to read | New `quotes`, `quote_items`, `quote_events` (sent, opened, accepted, declined with a reason, expired). A quote converts to a job and an invoice |
| Invoices | App API | Totals in integer cents; `gst_cents` is described as exactly 10% of the subtotal | Some lines are GST-free, so 10% of the subtotal is wrong for them. No cost per line, so margin cannot be worked out | Add `gst_cents` and `gst_free` per item and sum them. Add `cost_cents` and `kind` (labour, material, call-out) per item |
| Expenses | App API | None. Receipts are read by Textract but not stored as money | Profit and the BAS estimate need GST paid on expenses | New `expenses` (supplier, amount, GST, date, receipt file, optional `job_id`) |
| Reviews | Both | `job_id` unique with no foreign key; rating with no range check | A review can point at a job that does not exist | Foreign key to jobs, `check (rating between 1 and 5)`, `source` (in app, Google) |
| Subscriptions | Both | Per tradie, no seats, no one-off purchases | Business is priced per seat and the template store sells one-off templates | Move subscriptions to the org with a `seats` column. New `purchases` table (kind template, price, GST, Stripe ids, refunded at). Template flags are built from it |

## Not to standard

One set of rules for both databases, written into the db README so every new table follows it.

| Rule | Affects | Today | Standard |
| --- | --- | --- | --- |
| Enums | Both | Core uses upper case (`ACTIVE`, `OWNER`); business uses lower case. Some statuses are plain `text` (`enquiries.status`, `payouts.status`) | Lower-case Postgres enums everywhere a value set is fixed; `text` with a `check` where values change often |
| Text types | Both | `varchar(n)` for phone, email, Stripe ids next to `text` elsewhere | `text` plus a `check` on length or format. Phone stored as E.164 (`+61412555019`) |
| JSON | App API | `jobs.parts_needed` is `json` | `jsonb` only |
| Money | Both | Integer cents, which is right | Keep cents. Use `bigint` for any sum or lifetime total (`customers.total_spent_cents`). Always store `currency` next to an amount that can leave Australia |
| Time | Both | `timestamptz` everywhere, which is right. Day buckets (`traffic_daily.day`, `earnings_summaries.period_start`) do not say which time zone | Instants as `timestamptz`; calendar days as `date` in the org's time zone, stored on the org |
| Keys | Both | `uuid` everywhere; `gen_random_uuid()` in core and `defaultRandom()` in business; text ids for templates | Keep `uuid` for rows and text slugs for catalogue items. Move to UUID v7 for new high-volume tables so inserts stay in order |
| Foreign keys | App API | Several references with no constraint: `reviews.job_id`, `invoice_items.parts_library_id`, `jobs.call_log_id` | Every reference has a constraint, with an explicit `on delete` |
| Indexes | App API | Single-column `tradie_id` indexes, plus `location_pings_recorded_idx` that every insert has to maintain | Lead every index with the tenant key, then the filter, then the sort. Drop indexes no query uses |
| Checks | App API | Business has good checks. Core has almost none (rating, counts, amounts) | Check every range, every non-negative amount, every status pair that must agree |
| Deleting | Both | Hard deletes with cascades. No soft delete, no personal-data removal | `deleted_at` on customer-facing records, a redaction job for personal data, and an ordered clean-up when `account.deleted` arrives: other orgs keep their records with the person shown as a former team member (see Product rules) |
| Updated at | Both | Set by application code | A shared `set_updated_at()` trigger on every table with the column |
| Naming | Both | Mostly consistent snake case. Index names mix `_idx` and `_unique` suffixes and one index is named like a unique (`outbox_org_version_type_idx`) | `<table>_<columns>_idx`, `<table>_<columns>_key`, `<table>_<column>_check`, `<table>_<target>_fk` |

## Audit, traceability and payment safety

Money rows are never edited or deleted: every change is a new row, every row says who did it and in which request, and every step that can be retried is safe to run twice. Today core has some of this (a guard so the app and the webhook cannot both mark an invoice paid, a webhook inbox, `payment_events`) but the guards are partial and there is no general audit trail.

![Every payment step has a guard that makes a repeat harmless](images/2026-11-29-database-schema-review-payment-guards.png)

**Gaps found in the code today**

| Where | Affects | What happens now | Risk | Fix |
| --- | --- | --- | --- | --- |
| `raw_webhooks` | App API | Duplicate check is a select, then an insert; `(provider, event_id)` has a plain index. `attempts` is stored as text | Two deliveries of the same event at once both get in | Unique constraint on `(provider, event_id)`, `insert … on conflict do nothing`, `attempts integer` |
| Offline sync | App API | Duplicate keys live in Redis for 7 days; the check and the mark are two separate steps | Redis flush or two parallel replays apply an action twice; a phone offline for 8 days replays everything | `idempotency_keys` table in Postgres, claimed before the action runs |
| Provider idempotency | App API | The Stripe key is the invoice id | Stripe forgets keys after 24 hours, so a retry next day makes a second charge; changing the amount with the same key fails | Key is a new `payment_attempts.id` per attempt, sent to whichever provider runs it |
| Marking paid | App API | `paid_cents` is set to the invoice total | Part payments and refunds cannot be shown; the history is lost | `paid_cents` is the sum of ledger rows |
| `payment_events` | App API | Free-form type and metadata, no unique key, written after the invoice update in a separate step | A crash in between leaves a paid invoice with no event | Replaced by `payment_ledger`, written in the same transaction |
| Provider coupling | App API | Stripe calls and Stripe ids sit directly in the payment, webhook and payout services | A second provider means changing invoices, webhooks and payouts | One adapter per provider; tables store `provider` + `external_id`, never Stripe-named columns |
| Invoices | App API | Can be edited after they are sent | What the customer saw cannot be proven | Lock on send; corrections become a credit note or a new revision |

**New tables**

| Table | Affects | Database | Rules |
| --- | --- | --- | --- |
| `audit_log` | Both | Both | Append only (no update or delete grant). `at`, `org_id`, `account_id`, `profile_id`, `action`, `entity`, `entity_id`, `changes` (before and after of the changed fields only), `request_id`, `source` (app, panel, website, webhook, worker), `ip_hash`. Monthly partitions. Money entries kept 7 years (the ATO asks for 5) |
| `idempotency_keys` | Both | Both | Unique `(scope, key)`. Stores a hash of the request and the response. Claimed with an insert before the work; a repeat with the same key and body returns the stored response, a different body gets 409. Kept 30 days |
| `payment_provider_accounts` | App API | Core | Which providers an org has connected: `org_id`, `provider` (stripe first; square, tyro, airwallex or PayTo later), `external_account_id`, `status`, `capabilities` (card, card present, bank transfer, payouts), `is_default`. Unique `(provider, external_account_id)`. API keys and secrets stay in the secrets manager, never in this table |
| `payment_attempts` | App API | Core | `invoice_id`, `provider_account_id`, `provider`, `external_id` (the provider's payment id), `amount_cents`, `currency`, `method`, `status` (created, processing, succeeded, failed, canceled), `request_id`. Unique `(provider, external_id)`. Partial unique index: one attempt per invoice in created or processing |
| `payment_ledger` | App API | Core | One row per money movement: charge, refund, dispute, dispute won, cash, adjustment. Signed `amount_cents`, `gst_cents`, `fee_cents`, `currency`, `provider` (`manual` for cash), `external_id`, `attempt_id`, `request_id`, `recorded_by_profile_id`, `provider_data` (the raw fields, kept for audit; no logic reads them). Unique `(provider, external_id)`. Never updated |
| `invoice_revisions` | App API | Core | A frozen copy of the invoice and its lines each time it is sent. The PDF and the pay link point at a revision |
| `reconciliation_issues` | App API | Core | Mismatches found by the nightly job against each provider's settlement records. Raised to a person, never fixed automatically |

**A new provider is one adapter, not a schema change.** Stripe is the only provider at launch, but nothing outside its adapter knows that. Each adapter does the same six things: create a payment, refund, verify a webhook signature, translate the provider's events into ours, list settlements, and list payouts. Our own event names (`payment.succeeded`, `payment.failed`, `refund.succeeded`, `dispute.opened`, `dispute.closed`, `payout.paid`) are all the ledger, invoices, audit and outbox ever see. Webhooks arrive at `/webhooks/:provider`. `provider` and `method` are text columns with a check constraint, so adding one is a one-line migration. `payouts` gets the same `provider` + `external_id` pair.

**Money lands in the account of the org that owns the invoice.** Every invoice sent and every payment taken in the app goes to the wallet of the org behind the profile in use: the business's account when the tradie works as crew, their own sole trader account when they work for themselves. TradieMate never holds the money in between.

![The profile in use decides whose account gets paid](images/2026-11-29-database-schema-review-money-lands.png)

| Rule | Affects | How the schema and API enforce it |
| --- | --- | --- |
| An invoice belongs to the org of the profile that made it | App API | `invoices.org_id` comes from the session's `profile_id`, never from the request body, and cannot change after the invoice is created. The app shows "Invoicing as …" with the business name before sending |
| A charge uses that org's account and no other | App API | `payment_attempts` has `org_id`, with composite foreign keys to `invoices (org_id, id)` and `payment_provider_accounts (org_id, id)`. A crew member's own account cannot be picked for the business's invoice, even by a bug. Both keys need a unique `(org_id, id)` on `invoices` and on `payment_provider_accounts`; the one on `invoices` is added in C2 together with `org_id`, before this foreign key is created |
| TradieMate never holds the money | App API | The charge is a direct charge on the org's connected Stripe account. TradieMate takes 0% of customer payments and must not take a platform cut on the charge (ADR-0015 B7). Today `stripe.service.ts` creates PaymentIntents with no connected account, so money would land in TradieMate's own account. This must change before launch |
| Only an owner or admin connects or changes the account | App API | Role check in the API; every change writes an `audit_log` row and tells the owner. Crew can take payments into the account but never see or change its bank details |
| No connected account, no card payment | App API | Card and tap to pay are hidden. Crew see "Ask the owner to set up payments"; cash or bank transfer can still be recorded as a `manual` ledger row |
| Crew taking a payment for the business | App API | The ledger row's `recorded_by_profile_id` is the crew member; the money still goes to the business. Paying crew their share is payroll, not a split of the payment |
| The invoice shows the right business details | App API | Business name, ABN and GST registration are copied from the org into `invoice_revisions` when it is sent. GST is added only when that org is registered for GST, so a sole trader under the $75,000 threshold sends invoices without it |

Website payments follow the same rule and touch both APIs: the Business API resolves hostname, then site, then `org_id`; the App API creates the charge on that org's account.

**Status changes are one-way.** Invoices go draft, sent, part paid, paid, refunded or void; attempts go created, processing, then succeeded, failed or canceled. A trigger rejects any move backwards, so a late webhook cannot turn a paid invoice back into sent.

**One id follows a payment everywhere.** The API makes a `request_id` for each request (or takes the app's). It is written to every row above, sent to the provider in metadata, copied into outbox events, and logged. Searching one id shows the tap, the attempt, the provider's events, the ledger row, the audit rows and the receipt.

The business database follows the same rules for template purchases and publishes: `audit_log` and `idempotency_keys` there too, with `site_activity_log` becoming a view over the audit log.

## Scale blockers

Seven things will jam as tradies, sites and traffic grow. Two of them block screens already designed; the rest are cheap if done before launch.

![The tenant key and insights facts bite soon; fix the cheap ones before launch](images/2026-11-29-database-schema-review-scale-blockers.png)

| Blocker | Affects | Why it jams | Fix |
| --- | --- | --- | --- |
| Core keyed by tradie | Both | A crew of five means five separate data silos. Shared customers, the owner's view, per-seat billing and moving a job between people all fail | Org as the tenant key everywhere (see Core tables) |
| Insights join two databases live | Both | Every Insights page would call core for jobs, invoices and time, then join with traffic in the business API. Slow at 100 orgs, unusable at 10,000 | A `org_daily_facts` table in the business database: one row per org, day and job type, built by the worker from core events (`invoice.paid`, `job.completed`, `quote.decided`). Insights read only that table |
| Unpartitioned high-volume tables | Both | `location_pings` takes a point every few seconds per driving tradie: about 2 million rows a month at 200 active tradies (one point every 10 seconds while driving, about 1.3 hours of driving a day, 22 working days). `analytics_events`, `raw_webhooks`, `outbox`, `event_inbox` and the coming `traffic_events` also only grow | Monthly range partitions on the time column, drop old partitions instead of deleting rows. Keep pings 90 days (privacy), traffic events 90 days, outbox and inbox 30 days after done |
| No row-level security | Both | One missed filter shows another business's customers. Risk grows with every new route and developer | RLS on every tenant table in both databases, set per request |
| Day buckets without a time zone | Both | Reports and BAS totals shift by a day around midnight UTC, which is 10 am in Brisbane | Org time zone stored on the org; every daily table uses the org's local date |
| One site per org, no slug history | Business API | A business with two trades, or a renamed one, needs a schema change and loses links | Drop the unique constraint, add `site_slugs` with redirects |
| Full copy per site version | Business API | A site document of about 50 KB times one publish a day is small, but builds in R2 add up | Keep 20 versions and their builds per site |

## Expansions the roadmap needs

New tables, grouped by the screen that needs them. Everything here is new; nothing replaces a table above.

| For | Affects | Database | New table | Key columns |
| --- | --- | --- | --- | --- |
| Traffic, Insights leads | Business API | Business | `traffic_events` (monthly partitions, 90 days) | `org_id`, `site_id`, `occurred_at`, `kind` (view, call tap, quote request, booking, payment), `path`, `source`, `device`, `visitor_hash` (daily salted, no cookies) |
| Site renames | Business API | Business | `site_slugs` | `site_id`, `slug` (unique), `is_current`, `retired_at` |
| Enquiries | Business API | Business | `enquiry_photos` | `enquiry_id`, `r2_key`, `bytes` |
| Domain screen | Business API | Business | `domain_checks` | `domain_id`, `checked_at`, `dns_ok`, `ssl_ok`, `error_code` |
| Site builder | Business API | Business | `site_activity_log` | `site_id`, `actor_member_id`, `action` (edited, published, template switched, domain added), `at` |
| Insights, Overview, Monday email | Both | Business | `org_daily_facts` | `org_id`, `day`, `job_type_id`, `jobs_done`, `revenue_cents`, `cost_cents`, `labour_minutes`, `driving_minutes`, `quotes_sent`, `quotes_won`, `enquiries`, `paid_online_cents` |
| Monday email | Business API | Business | `digest_sends` | `org_id`, `week_start`, `sent_at`, `opened_at` |
| Organisation | Both | Core | `organisations` (renamed `tradie_groups`), `profiles`, `profile_document_shares`, `account_busy_times` | `timezone`, `abn`, `seat_limit`; member `role`, `cost_rate_cents`, `status` |
| Quotes | Both | Core | `quotes`, `quote_items`, `quote_events` | `status`, `total_cents`, `gst_cents`, `valid_until`, `link_token`; events `kind`, `at`, `reason` |
| Insights crew | App API | Core | `job_time_entries` | `job_id`, `member_id`, `kind` (driving, on site), `started_at`, `ended_at` |
| Insights money | App API | Core | `expenses` | `org_id`, `supplier`, `amount_cents`, `gst_cents`, `spent_on`, `job_id`, `receipt_file` |
| Insights by job type | App API | Core | `job_types` | `org_id`, `name`, `repeat_every_days` (for repeat work reminders) |
| Repeat work | App API | Core | `service_reminders` | `customer_id`, `job_type_id`, `due_on`, `sent_at`, `booked_job_id` |
| Template store, Business seats | Both | Core | `purchases`, `org_subscriptions` | purchase `kind`, `item_id`, `amount_cents`, `gst_cents`, `provider`, `external_id`, `refunded_at`; subscription `seats` |
| Jobs | Both | Core | `job_media` | `job_id`, `file_key`, `kind` (before, after, receipt), `show_on_site` |

`org_daily_facts` is the one that changes the architecture. It needs new core events (`invoice.paid`, `job.completed`, `quote.decided`, `expense.added`) through the existing outbox, so the business worker can keep the facts current without reading core's tables. History is backfilled the same way: a one-off job in core replays past invoices, jobs, quotes and expenses as events through the outbox. The business worker never queries the core database, not even once.

## Migration order

Ten migrations, each with its own ADR and one check that proves it worked. B1 and B2 can start today because the business database is empty. C2 is the big one and the reason to start core now. Each ADR starts as `STATUS: PENDING_HUMAN_APPROVAL` and no code is written before it is approved; open question 1 must be answered before the C1 ADR.

![Business fixes land now; core moves to org keys before anything else](images/2026-11-29-database-schema-review-migration-order.png)

**How every core step runs (expand and contract)**

1. Expand: add the new column or table, nullable, with no reader yet.
2. Write both: the API writes old and new for one release.
3. Backfill in batches of about 5,000 rows, off-peak, with a progress row per table so it can resume.
4. Switch reads behind a flag, compare results for a week.
5. Contract: make the column `not null`, add the constraint, remove the old reads.

No step locks a big table: indexes are built `concurrently`, and constraints are added `not valid` and validated afterwards.

## Open questions

- [ ] **Answer first, it blocks C1 and C1 blocks everything:** rename `tradie_groups` to `organisations` in C1, or keep the name and only add columns? Renaming touches every query once; keeping it confuses every new reader.
- [ ] A tradie who already has customers joins someone else's business: do their existing customers stay in their personal org (proposed), or can they choose to bring some across?
- [ ] Row-level security in both databases (C3 and B1), or only in business for now?
- [ ] How long to keep GPS pings: 90 days is proposed. Is a longer record needed for disputes?
- [ ] Is `org_daily_facts` built only from new events, or do we also replay history? Either way it arrives as core events, never as a direct read of the core database.
- [ ] Keep one site per org as a product rule for now? The proposal drops only the database constraint.
- [ ] Does an org see a profile's busy times from other work by default, or only after the person turns it on?
- [ ] Can a personal org invoice before it has its own ABN, or is an ABN required when the second profile is created?
