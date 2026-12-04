# Business Panel: closing the API gaps (v2)

Status: APPROVED 2026-12-05 (see [ADR-0042](../decisions/2026-12-05-panel-api-gaps-v2.md))
Date: 2026-12-05
Scope: `tradie-mate-api` (Internal API v2), `tradie-mate-business/api` (facade and native routes), `tradie-mate-business/worker` (nothing new), `packages/contracts`, `tradie-mate-business/panel`, one prop-only change in `packages/ui`.
Builds on: [Panel API wiring](2026-12-04-panel-api-wiring.md) (ADR-0039), [Panel API completion](2026-12-02-panel-api-completion-and-core-wiring.md) (ADR-0036, ADR-0037), [Panel modules](2026-12-02-business-panel-modules.md)
Governed by: ADR-0015 (scope freeze), ADR-0040 (tenant isolation), ADR-0041 (organisation tenancy)

## 1. Purpose

The Panel is wired to real data, but many board elements were removed because the API had no source for them. This spec adds the sources that can be added without new tables, providers or feature areas, lists what cannot, and first fixes defects found in the screens that are already wired.

Facts below were read from the working tree on 2026-12-05. The tree held uncommitted Phase 1 and Phase 2 changes that were still being written while it was read, so re-check file contents at the start of Phase B.

## 2. Defects found in the current wiring (Group 0)

D1 and D2 were confirmed by running the contract schemas. The rest were confirmed by reading the code. The existing Panel tests mock the shape the Panel expects, not the shape the API sends, so they pass anyway.

| # | Defect | Effect | Fix |
|---|---|---|---|
| D1 | Panel parses `GET /v1/overview` with `overviewSchema`; the API sends `{ core, native }` | **Overview always shows an error** | Parse with `overviewResponseSchema` |
| D2 | Panel sends `{ profileId }` to job assignment; the schema also requires `day` | **Every assignment returns 422** | Send the target day; the week grid passes the column's day, the keyboard path asks for it |
| D3 | Needs-you kinds are `invoice_overdue`, `review_reply`, `quote_stale`; the Panel maps `overdue`, `review`, `enquiry`, `unassigned` | Every task shows a generic "Open" link to Overview | Map the real kinds; type `kind` as an enum in contracts |
| D4 | Reports windows are rolling (30, 90, 365 days) but labelled "This month", "This quarter", "This year"; the BAS block uses the same window | **Wrong BAS figures** | Calendar periods to date (section 5.2) |
| D5 | Revenue and weekly revenue exclude GST but are labelled "GST included" and "Sales, GST included" | **Wrong money label** | Core returns inclusive figures (section 5.2) |
| D6 | The nudge confirm says it texts the "opened" count. Core texts sent quotes older than 3 days, opened or not, up to 20, skipping recent ones | Confirm names the wrong recipients | Core returns `nudgeEligibleCount`; the confirm uses it |
| D6b | "Average reply" is the time customers take to accept or decline, shown as the tradie's reply time | Misleading metric | Relabel "Customers answer in" |
| D7 | "From website" filter compares `Website` to the enum `WEBSITE`; raw enums are shown | Filter always empty | Label map in the adapter |
| D8 | The Panel sends no `Idempotency-Key` on notes or assignment, so Business derives one from the content, and Core replays completed keys with no expiry | **Saving A, then B, then A again reports success but keeps B** | Panel sends one key per intent on every write |
| D9 | Public reviews are stored without `customer_id` | Reviews show "Customer" instead of the name | Core falls back to the job's customer |
| D10 | Schedule builds its date range with `toISOString()` | Before 10 am AEST the week starts yesterday | Build the day in the business timezone |
| D11 | `GET /v1/payments/invoices` allows managers although the approved route table says owner only; `/v1/overview` sends money to managers | Role leak | Owner only for invoices; redact money for managers (section 4) |
| D12 | Sidebar shows fixed badges (3, 4, 2, a warning dot) and "Dave's Plumbing · 3 people · Brisbane" on every screen. `/dashboard/templates` and `/dashboard/intro` show invented content with no "Sample data" label | Invented data presented as real | Sidebar takes name and badges as props; use `orgName` from `/v1/me`; no badges; label the two screens |
| D13 | A second request with a key still `processing` runs the side effect again | A concurrent double submit can send two texts | Return 409 while processing (stale after 60 s may retry) |
| D14 | Customers, invoices, quotes and reviews fetch the first page only; ADR-0039 required "Load more" | Rows past 25 are unreachable; counts look complete | `useInfiniteQuery` and "Load more" |
| D15 | `GET /v1/enquiries` and `GET /v1/sites/:id/versions` apply the cursor in memory to the first `limit+1` rows | Page 2 returns one row and stops | Keyset query on `(created_at, id)` and `(number)` |

Group 0 also contains the **test database guard** (moved forward from Phase D). Core, Business and the worker load `.env` with `dotenv`, and Core's test defaults use `??=`, so a plain `npm test` can connect to the database named in `.env`. Before any test run in Phase B: when `NODE_ENV=test`, do not load `.env`, and exit if `DATABASE_URL`, `DIRECT_DATABASE_URL`, `BUSINESS_DATABASE_URL` or `REDIS_URL` is not `localhost`, `127.0.0.1` or `::1`. The guard has its own test.

## 3. Common rules

- **Owner of the data.** Core owns customers, jobs, invoices, quotes, reviews, profiles, documents, money and GST. Business owns enquiries, traffic, sites and templates. Business passes Core responses through and adds role redaction. It never reads Core tables.
- **Routes.** Core: `/internal/orgs/:orgId/...`. Business: `/v1/...`. Schemas live in `packages/contracts`, exported through `./panel`.
- **Money** is integer cents. **GST is computed only in Core.** The Panel formats; it never adds, subtracts or derives GST or money totals. Percentage change between two returned values is allowed.
- **Org scope.** Every Core query filters by `org_id` and runs under the tenant context from ADR-0040/0041. Each new read gets a two-org isolation test.
- **Roles.** Business enforces them. Core trusts the service token.
- **Pagination.** `?cursor=&limit=` (default 25, max 100) returning `{ items, nextCursor }`. Aggregates are bounded by period or by the number of profiles.
- **Writes.** No new write routes. Fixes to existing writes (D8, D13) keep `Idempotency-Key` and `audit_log`.
- **Compatibility.** Fields are added, not removed. Every new contract field is optional or nullable, so a newer Panel works against an older Core. Deploy Core, then Business, then Panel. `packages/contracts` is built first.
- **No migration.** Nothing here changes a table or a column.
- **Personal data.** New fields crossing to Business: customer phone and job notes on the schedule, customer names in task details, a 120-character enquiry preview (already in Business). None are logged or stored by the Panel.
- **Tests per field.** Core service unit test, Core route test, two-org isolation, Business facade test (role, pass-through, core failure), contract parse test. DB integration tests run only on a disposable local database.

## 4. Role gating

| Data | Owner | Manager |
|---|---|---|
| Overview `money`, `recentPayments`, overdue-invoice tasks | yes | `money: null`, empty list, tasks removed |
| `/v1/payments/*` reads, `/v1/reports` | yes | 403 |
| Invoice reminder (`POST`) | yes | 403 (it is only reachable from Payments) |
| Customer `spentCents`, `owedCents`, `overdueCents`; invoice amounts in history | yes | `null` |
| Quote amounts, schedule, reviews, enquiries, traffic, templates list | yes | yes |
| Template checkout | yes | 403 |

The manager rows for Overview and Customers are recommendations (open question 4).

## 5. Field groups

Route notation: **Core** is the internal route, **Panel** is the Business route. "Pass" means Business forwards the Core response (after role redaction).

### 5.1 Group "Links and identity" (size M)

| Field (zod) | Owner | Core / Panel route | Source | Unlocks |
|---|---|---|---|---|
| `quoteListItem.customerId: uuid` | Core, pass | `GET /quotes` / `/v1/quotes` | `quotes.customer_id` | Quotes "View customer" |
| `quoteListItem.jobTitle: string\|null`, `suburb: string\|null` | Core, pass | same | `quotes.job_id`, else first quote item | Quotes card job line |
| `GET /customers/:id/jobs` returns `cursorPage({ jobId, title, status, scheduledAt\|null, completedAt\|null, invoice: { number, status, totalCents\|null, owedCents\|null }\|null })` | Core, pass (new route in existing group) | `/internal/.../customers/:id/jobs` / `/v1/customers/:id/jobs` | `jobs`, `invoices` | Customers "History" |
| Schedule jobs add `customerId\|null`, `customerName\|null`, `customerPhone\|null`, `notes\|null` (assigned and unassigned) | Core, pass | `GET /schedule` | `jobs`, `customers` | Schedule day cards |
| Schedule adds `people: [{ profileId, name, role, licenceStatus: 'ok'\|'expiring'\|'blocked'\|'none_on_file', licenceExpiresAt\|null }]` for **all active profiles** | Core, pass | `GET /schedule` | `profiles`, `trade_documents`, same rule as assignment (`blockingDocuments`); expiring means within 60 days | Roles, licence stripes, assigning someone with no jobs. Status only, no document details. Read-only: no Team feature |
| `recentPayments[]` add `invoiceNumber`, `method: 'card'\|'cash'\|'bank_transfer'\|'other'\|null` | Core, pass | `GET /overview` | `invoices` | Overview payment line |
| `needsAttention[]` add `detail: string\|null`; `kind` becomes an enum | Core, pass | `GET /overview` | customer name, owing amount, quote age | Overview task detail |
| `invoiceListItem.profileId\|null`, `profileName\|null` | Core, pass | `GET /payments/invoices` | `invoices.job_id` to `jobs.assigned_profile_id` | Payments "Tradie" column |
| `reviewListItem.profileName\|null`, `suburb\|null`, `jobTitle\|null` | Core, pass | `GET /reviews` | `reviews.job_id` | Reviews row detail |
| `reviewsSummary.distribution: [n5,n4,n3,n2,n1]`, `byProfile: [{ profileId, name, count }]` | Core, pass | `GET /reviews/summary` | `reviews` | Rating bars over all reviews, tradie filter chips (the `profileId` query already exists) |

The tradie name on a schedule job is already carried by the `people` grouping; no extra field.

### 5.2 Group "Money" (size M)

Periods are calendar periods **to date** in the organisation timezone: week from Monday, month from the 1st, quarter from 1 January, April, July or October, year from 1 July (Australian financial year). Today is included. The optional `from` query keeps its current behaviour.

GST basis stays as it is today: paid invoices (cash basis). `exclusions` says so, and also says when no expenses are recorded, because Core currently has **no route that writes expenses**.

| Field | Owner | Route | Definition | Unlocks |
|---|---|---|---|---|
| `customerSummary.owedCents`, `overdueCents` (int, nullable for managers) | Core | `GET /customers`, `/customers/:id` | Unpaid balance of SENT and OVERDUE invoices; overdue uses the payments-summary rule | Customers balance, "Owing" |
| Query `GET /customers?owing=true` | Core, pass | same | Server-side filter, so paging stays correct | "Owing" filter |
| `overview.money.expectedNext30Cents`, `expectedNext30Count` | Core, pass | `GET /overview` | Unpaid balance of invoices due within 30 days, including overdue. Labelled "expected" | Overview "Next 30 days" (money in only) |
| `overview.money.afterBasCents` | Core, pass | `GET /overview` | `paidThisMonthCents - keepForBasCents` (month basis, matching the tile) | Overview "is yours" line |
| `overview.money.owedCount`, `overdueCount`; `paymentsSummary.invoiceCount`, `owedCount`, `overdueCount` | Core, pass | `GET /overview`, `/payments/summary` | Counts | "7 invoices" notes, "Showing 25 of 41" |
| `reports.from`, `to`, `salesInclGstCents`, `weeklySalesInclGstCents[]` | Core, pass | `GET /reports` | Totals including GST for the selected period | Correct labels (D5) |
| `reports.bas: { from, to, salesInclGstCents, gstCollectedCents, gstOnExpensesCents, basGstToPayCents } \| null` | Core, pass | `GET /reports` | Always the **current BAS quarter**, whatever period is selected. `basGstToPayCents = collected - on expenses`, signed (negative means a refund). `null` when the business is not GST registered | Reports "FOR YOUR BAS", "GST to pay so far". Replaces `basGstCollectedCents` and `basGstOnExpensesCents` in the Panel; the old fields stay until the next contract cleanup |

Core overview's `today`, `keepForBasCents` and owed figures keep their current definitions.

### 5.3 Group "Website" (size M)

| Field | Owner | Route | Definition | Unlocks |
|---|---|---|---|---|
| `enquiryListItem.messagePreview: string\|null` | Business | `GET /v1/enquiries` | First 120 characters; `null` when redacted | Enquiries list rows |
| `trafficSummary.series: [{ date: 'YYYY-MM-DD', visits }]` | Business | `GET /v1/traffic` | One point per day in range, zero-filled. The Panel groups by month for 12 months | Traffic chart |
| `templatesListResponse` (new schema): `{ templates: [{ id, name, trades, tier, previewImages, owned, description\|null, priceCents, currency, current }] }` | Business | `GET /v1/templates` | `current` when any of the org's sites uses it. `description` is an optional field added to the preset JSON and the seed (no column). `stripePriceId` is no longer returned | Templates store |
| `overview.native.viewsThisMonth`, `requestsThisMonth`, `lastPublishedAt\|null` | Business | `GET /v1/overview` | Month to date; latest `site_versions.published_at` | Overview "Your website" group (hidden without the website plan) |

Known limits, shown honestly: traffic days are UTC days; `paidOnlineCents` is never written, so "Paid online" stays removed; pages and devices cover a fixed 90 days and say so; photo files have no read URL, so only a photo count is shown.

**Important:** the published site renderer (`packages/site-sections`) renders only the hero and sends no visit events and no enquiry form. Until that ships, a real customer's Enquiries and Traffic screens will correctly show empty states.

### 5.4 Group "Period deltas" (size S, after Money)

The comparison window is the previous calendar period cut to the same number of elapsed days (1 to 5 December compares with 1 to 5 November). `previous` is `null` when the business had no data in that window; the Panel then shows no note.

| Field | Route | Unlocks |
|---|---|---|
| `overview.money.paidPreviousMonthToDateCents: int\|null` | `GET /overview` | "Paid this month" change on last month. "Owed" is a point-in-time figure and has no delta |
| `reports.previous: { from, to, revenueCents, jobsCount, averageJobCents, repeatRate }\|null` | `GET /reports` | Four metric notes |
| `quotesSummary.periodFrom`, `periodTo`, `winRate` (now month to date, by decision date), `waitingCount`, `nudgeEligibleCount`, `averageWonCents\|null`, `previous: { winRate, averageReplyHours, averageWonCents }\|null` | `GET /quotes/summary` | Quote metric notes, "Average won quote", D6 |

All Core, passed through.

### 5.5 Group "Aggregates" (size S)

| Field | Route | Role | Unlocks |
|---|---|---|---|
| `reports.byProfile: [{ profileId\|null, name\|null, revenueCents }]` (same basis as `revenueCents`) | `GET /reports` | owner | Reports "By person" |
| `quotesSummary.won: { count, totalCents, items: [{ quoteId, customerName, jobTitle\|null, totalCents }] }` (month to date, top 5) | `GET /quotes/summary` | owner, manager | Quotes "Won this month" |

**Core has no route that creates or updates quotes.** Every quote figure is correct but empty for a real business until one exists.

## 6. Not built (recommend defer)

| Item | Why | What it would need |
|---|---|---|
| Auto-ask for reviews (setting route and switch) | Needs a new column and a scheduled sender that does not exist. A switch without the sender would claim something that never happens | Migration, worker job, Spam Act review, ADR |
| Enquiry suburb | No column, and the public contract has no field to collect it | Migration, public form, ADR |
| Stripe fee cents (Payments footer) | `payment_ledger.fee_cents` exists but is never written | Fetch Stripe balance transactions in the settlement path (ADR-0040 area). No new provider |
| Forecast money **out** | No source for upcoming bills | A new feature area (ADR-0015 B8) |
| Win rate by reply speed | Needs enquiry reply time (Business) joined to quotes (Core); no quote writer | Quote creation flow first |
| Loss reasons | `quote_events.reason` is never written | A decline flow that records a reason |
| Payouts list, Xero status, exports, "New invoice / quote / job / customer", "Share a review link" | No approved route | Own ADR each |
| Insights, Digest, Team, Integrations, Settings, Plan, Customer texts | ADR-0015 / ADR-0037 | Stay "Sample data" |
| `/dashboard/track` | `POST /public/track` is the website analytics beacon, not job tracking. The screen cannot be wired to it | Recommend removing it from navigation and returning not-found |

## 7. Screens after this work

| Screen | Result |
|---|---|
| Overview | Real data. No "going out" figure |
| Customers | Real balance, Owing filter, history |
| Payments (invoices) | Real tradie column and count. No fee footer. Payouts tab stays "Sample data" |
| Reports | Real comparisons, BAS quarter, By person |
| Quotes | Real links, titles, won, metrics. No "Fast replies win", no "Why you lost" |
| Reviews | Real filters and detail. No auto-ask switch |
| Schedule | Real people, licence state, day cards |
| Enquiries | Wired; "Sample data" removed. No suburb |
| Traffic | Wired; "Sample data" removed. No "Paid online" |
| Templates store | Wired; "Sample data" removed. Shows the **3 templates the API has**, not the 8 sample cards |
| Template picker, preview, buy, intro, Editor, Published | "Sample data" (see the [Editor spec](2026-12-05-panel-editor-wiring.md)) |
| Others in section 6 | "Sample data" |

Mock files deletable after Phase C: `_data/enquiries.ts`, `_data/traffic.ts`, `_data/templates.ts`. `_data/payouts.ts`, `insights.ts`, `team.ts`, `permissions.ts`, `plan.ts`, `integrations.ts` stay.

## 8. Ranking and delivery order

Screens unlocked by the requested field groups:

| Group | Screens | Count |
|---|---|---|
| Links | Overview, Customers, Quotes, Schedule | 4 |
| Money | Overview, Customers, Payments, Reports | 4 |
| Website | Overview, Enquiries, Traffic, Templates | 4 |
| Identity | Payments, Reviews, Schedule | 3 |
| Period deltas | Overview, Reports, Quotes | 3 |
| Aggregates | Reports, Quotes | 2 |
| Settings | Reviews | 1 (deferred) |

Proposed order. Links and Identity are delivered together because they change the same queries.

| Step | Work | Size | Reason for position |
|---|---|---|---|
| B0 | Test database guard, D1 to D15 | M | Broken and unsafe things first. D1 and D2 need no API change |
| B1 | Links and identity | M | Six screens, no open product questions |
| B2 | Money | M | Fixes the BAS figures; needs questions 2 and 3 answered |
| B3 | Website | M | Independent of Core except Overview |
| B4 | Period deltas | S | Reuses B2's period helper |
| B5 | Aggregates | S | Lowest reach, quote data is empty today |

Sizes: S is about half a day of work, M about a day.

Group 0 items that are Panel-only (D1, D2, D3, D5 labels, D7, D8, D10, D12, D14) are done in B0, not left to Phase C, so the Panel works while the API work proceeds.

## 9. Verification

- Contracts: `npm run build`, `npm run type-check`.
- Core: `npm run type-check`, `npm test`, with the guard in place, in a shell with no inherited database variables, against a throwaway PostgreSQL (`initdb` into a temporary directory, loopback only) and a throwaway Redis port. Integration tests use the `C1_TEST_DATABASE_URL` / role `c1_test` convention already in the suite.
- Business API: `npm run type-check`, `npm test`.
- Panel: `npm run type-check`, `npm run lint`, `npm test`, `npm run build`.
- `scripts/e2e-panel-core.mjs` gains checks for overview, schedule and assignment, customer history, reports.
- Playwright accessibility snapshot of each changed screen when a local stack with a signed-in session is available; otherwise reported as not done.

## 10. Decisions (2026-12-05)

These override anything above that differs. The approver's full wording is in ADR-0042.

1. Phase B starts only when `git status` is clean and no other session is editing Phase 1/2 files. Re-read files at the start of each step.
2. Calendar periods to date; "This year" is the financial year from 1 July. All boundaries use the organisation timezone. Boundary tests: last day of a quarter, 30 June / 1 July, month rollover.
3. Reports BAS block is quarterly, the Overview tile monthly. UI copy says "guide only, not tax advice" and that monthly lodgers are not covered.
4. Money is `null` or hidden for managers on Overview and Customers, through one role-redaction helper.
5. Forecast shows money in only.
6. `/dashboard/track` leaves navigation and returns not-found. It is not wired to `POST /public/track`.
7. Template prices are **not** assumed GST inclusive. Check the seed and the checkout code (amount sent to Stripe, any GST line). Show "inc GST" only if confirmed; otherwise no GST label. Report the finding.
8. `packages/ui` `Sidebar` gains workspace name and badge props only. No existing prop or behaviour changes.

## 11. Acceptance

- ADR-0042 approved before code.
- D1 to D15 fixed, each with a test that fails without the fix.
- Every field in sections 5.1 to 5.5 has a contract entry, tests listed in section 3, and a Panel element.
- No migration, new table, new provider or new Core route group.
- No money or GST arithmetic in the Panel.
- No invented data on any screen without a "Sample data" label.
