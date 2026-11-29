# TradieMate Business: Website add-on and business panel spec

Nov 28, 2026 · @Khang Vo

## Summary

TradieMate Business is a paid extension that gives a tradie their own website and gives a trade business one panel to run its crew, customers, jobs and money. It is a separate service with its own database. It shares sign-in, entitlement and payments with the core app. The core app and the free public profile do not change.

**Who it is for**

- A solo tradie who wants their own look and web address. They buy the website add-on.
- A small trade business with 2 to 20 people that wants to give out jobs, track licences and see the books in one place. They buy the Business plan.

**In scope**

- Website builder: templates, tradie-specific sections, publishing, custom domains.
- Business panel: enquiries, customers, schedule, payments, reviews, traffic, team, reports, integrations, settings.
- Crew: roles, permissions, invites by mobile, join codes, licence gating.

**Out of scope for now**

- Sites for trades outside the tradie vertical. The older multi-industry website project is folded into this one and limited to tradies.
- Free-form drag-and-drop layout. Phase 3 at the earliest.
- Payroll, timesheets, stock and job costing.
- TradieMate assigning jobs to tradies. The business assigns its own jobs.

## Decisions so far

These were agreed in design review on 28 Nov 2026 and still need an ADR in `docs/decisions/`.

| # | Decision | Why |
| --- | --- | --- |
| 1 | The website and business panel are a separate service, deployed on their own subdomain. It may live in its own repo or an isolated monorepo folder that shares packages. | Keeps the core app small and lets the panel ship on its own schedule. |
| 2 | The service has its own Postgres database (AU region) and its own R2 bucket. | The core database must not grow with site content, analytics and audit logs. |
| 3 | Sign-in is shared with the core app through Better Auth. | One account, one password, one session. |
| 4 | Entitlement and payments are shared. The core API is the source of truth for what a business has paid for. | One bill, one Stripe customer. |
| 5 | Every tradie keeps a free default profile page. The website is a paid add-on on top. | The add-on is for people who want their own look and domain, not a gate on being found. |
| 6 | Published sites are built with Astro. The editor and panel are built with Next.js. | Fast static sites for customers; a rich app for the business. |
| 7 | A site is stored as data: a JSON list of sections and settings, using the same section types as the default profile. | One renderer, easy versioning, no arbitrary code on customer sites. |
| 8 | Published sites and custom domains are served from a separate registrable domain from the app. | Cookie and script isolation between customer sites and the signed-in app. |
| 9 | Licence and insurance badges are read live from the core app. An expired document removes its badge quickly. | Customers must never see a badge for a lapsed licence. |
| 10 | Teams sit on an organisation layer above tradies, with roles Owner, Manager and Tradie. The business assigns its own jobs. | Supports crews and future larger businesses without TradieMate acting as an employer or dispatcher. |
| 11 | People join a crew by an invite sent to their mobile. A join code is a backup and always needs owner approval. | Tradies use SMS more than email; a code alone can be shared. |
| 12 | Customers pay the business through Stripe. TradieMate takes no cut and never holds the money. | Same rule as the core app. |
| 13 | The product stays in the tradie vertical. | A narrow market is easier to win than a general website builder. |

## Plans and entitlements

There are three levels, and each one adds to the one before. All prices include GST. Only the core Solo price is decided. Website and Business prices are placeholders.

| Level | Price | What it adds |
| --- | --- | --- |
| Free profile | $0 | A public profile page at a TradieMate address. Booking and paying through it. |
| Website add-on | $15 a month (placeholder) | Own site with templates and tradie sections, own domain, traffic, enquiries inbox. Sold on top of Free or Solo. |
| Business | Per seat, not set | Everything in the website add-on, plus crew, roles, schedule, team licence tracking, reports, Insights, the Monday summary email, integrations, activity log. |

**How entitlement works**

- The core API holds each organisation's entitlements as flags, for example `site`, `custom_domain` and `crew_seats: 5`. Each flag is a separate Stripe price line on one subscription.
- The website service never decides what someone has paid for. It reads entitlements from the core API, caches them, and refreshes on a webhook from the core API when a subscription changes.
- If the cache is older than 1 hour and the core API cannot be reached, the service keeps serving published sites but blocks new publishes and new invites.

**When the add-on lapses or is removed**

- It stops at the end of the billing period.
- The custom domain shows a page saying the site has moved, linking to the free profile.
- The free profile keeps working, including bookings and payments.
- Site content is kept for 12 months, so adding the website back restores it as it was.
- On the Business plan, extra members lose access to the panel. Their own accounts and documents stay theirs.

## Architecture

The website service is a separate deployment with its own database; it reads plans, documents and reviews from the core app and never writes to the core database.

![Architecture: website service beside the core app](images/2026-11-28-business-architecture.png)

Customers only ever reach published sites. The business reaches the panel, which signs in through the shared Better Auth and reads plans from the core API.

**Data each side owns**

| Website service owns | Core app owns |
| --- | --- |
| Site JSON, versions, theme, uploaded site images | Users, sessions, organisations, members, roles |
| Custom domains and their state | Entitlements and Stripe subscriptions |
| Enquiries before they become jobs | Jobs, customers, quotes, invoices, payments |
| Traffic events and daily totals | Licences and documents, with check dates |
| Site activity log | Reviews |

**How the two sides talk**

- **Sign-in.** The panel checks the Better Auth session for every request. Organisation and role come from the core app.
- **Core to website.** Signed webhooks for subscription changed, document checked or expired, review added, member added or removed, account deleted. The website service rebuilds or updates the affected pages.
- **Website to core.** Calls to the core API to create a customer and job when an enquiry is accepted, and to start a Stripe payment. Enquiries stay in the website database until accepted.
- **Shared code.** Types, section schemas and the section renderer live in shared packages, so the free profile and the paid site draw sections the same way.
- **Domains.** App at the main domain, panel on a `sites.` subdomain of it, published sites on a separate registrable domain plus custom domains.

**Entitlement sync**

Only the core app writes entitlements. The website service keeps a read-only copy that the core pushes to it, and pulls a fresh copy when it matters.

1. **Source of truth.** Stripe webhooks go only to the core API. The core updates `entitlements` for the organisation and increases its `version` on every change.
2. **Outbox.** In the same transaction, the core writes an `entitlements.changed` event with `org_id`, `flags` and `version` to an `outbox` table. A core worker sends each event as a signed webhook to the website worker and retries with backoff until it gets a 200. A change can arrive late but cannot be lost.
3. **Read-only copy.** The website service upserts `entitlements_cache` only when the incoming `version` is higher than the stored one, so repeated or out-of-order events do no harm. Nothing in the website service can write to it otherwise.
4. **Pull when it matters.** An empty or older-than-1-hour copy is refreshed from `GET /internal/orgs/:id/entitlements`. Publishing a site, connecting a domain and inviting beyond the seat count always ask the core first.
5. **Core unreachable and the copy is stale.** Published sites keep running; new publishes and new invites are blocked.
6. **Nightly reconcile.** The website worker sends every `org_id` and `version` it holds. The core returns the ones that differ, and the worker pulls those again.

Buying the add-on from the panel:

```text
Panel (website)  -> core: create Stripe Checkout for the "site" price
Stripe           -> core webhook: subscription updated
Core             -> update entitlements (version 18) + write outbox, one transaction
Core worker      -> signed webhook -> website worker
Website service  -> upsert cache (18 > 17) -> editor and publish unlock
Panel            -> shows "Activating" and asks the core every 2 seconds meanwhile
```

Ruled out: reading the core database directly (breaks the separate database rule and freezes the core schema), putting entitlements in the session token (a plan change would not show until the token expires), and letting the website service listen to Stripe itself (two places reading one subscription). Sessions carry only `org_id` and `role`.

The same outbox carries every other core event the website service needs: document checked or expired, member added or removed, review added, account deleted. In the other direction, the website service sends only domain.activated and domain.removed, so the core can build customer links on the tradie's address. Each event type is defined once in `packages/contracts`.

**Source code layout**

One repository, separate deployable apps, separate databases. Shared code is libraries only.

```text
tradie-mate/
  tradie-mate-api/      Core API (Fastify), own deploy, core database
  tradie-mate-app/      Mobile app (React Native)
  tradie-mate-web/      Landing, free profile, customer pages (Next.js)
  business/             Website service, own deploys, own database
    panel/              Next.js: business panel and editor, at sites.<app domain>
    sites/              Astro: published sites, at <slug>.<site domain> and custom domains
    worker/             Background jobs: DNS and certificate checks, core webhooks,
                        traffic roll-ups, publishing snapshots to R2
    db/                 Drizzle schema and migrations for the website database
  packages/             Shared libraries, never deployed on their own
    domain/             Existing: money, GST, entitlement types
    ui/                 Existing: web design system
    site-schema/        New: zod schemas for site JSON and each section
    site-sections/      New: React section components, rendered without client JS
    contracts/          New: event and webhook types, HMAC signing, core API client
    auth/               New: Better Auth session check for the website service
```

- Apps import only from `packages/*`. `business/*` never imports `tradie-mate-api`, and the reverse, enforced by an ESLint `no-restricted-imports` rule.
- Packages never import an app.
- Each side has its own `DATABASE_URL` and R2 bucket. Neither connects to the other's database.
- `site-schema` and `site-sections` are used by the free profile in `tradie-mate-web`, the published sites in `business/sites` and the editor preview in `business/panel`, so a section looks the same in all three.
- The root `package.json` adds `business/*` to `workspaces`. CI deploys by path: a change in `business/**` deploys only the website service; a change in `packages/**` rebuilds both, and each deploys on its own.
- The panel's Customers, Schedule and Payments screens read from the core API. They do not copy that data into the website database.
- If a separate team takes over the website service later, `packages/*` can be published to a private registry and `business/` moved to its own repository without changing the boundaries.

## Website builder

A tradie gets a working site in under 10 minutes because it is filled from their profile, then shaped with sections made for trades, not a blank page.

**Set-up flow**

1. In the app, Profile, then Your website, explains the add-on next to the free profile and shows the price.
2. Choose a starting point: Clean, Photo first or Local services.
3. The site is filled from the profile: business name, trade, area, hours, rates, licences, photos and reviews.
4. The editor opens. The site is live on `<slug>.<site domain>` as soon as they publish.

**Sections**

| Section | What it shows | Source of content |
| --- | --- | --- |
| Emergency bar | A dark strip with the phone number and when to call: 24/7, after hours or weekends | Editor |
| Header | Logo, business name, menu, Book button | Profile and editor |
| Hero | Headline, short line, main button, optional Call button. Offers headline suggestions for the trade | Editor |
| Trust bar | Ticks such as Licensed, Insured, Fixed quotes, years in trade | Editor; Licensed and Insured only while documents are in date |
| Price list | Service name, price and type: From, Fixed or Quote | Editor, seeded from profile rates |
| Licences and insurance | Each document with the date it was checked | Core app Documents, read only |
| Recent work | Photos from finished jobs | Core app jobs, tradie picks which |
| Before and after | Two photos of one job with a slider | Core app job photos |
| Reviews | Real customer reviews | Core app reviews, cannot be edited |
| Suburbs I cover | Suburb chips for local search | Editor, seeded from service area |
| Guarantee | A stamp such as "12 months" with one line of terms | Editor |
| Quote request | A short form with optional photos and suburb | Editor; requests go to Enquiries |
| Book and pay | Request booking and Pay an invoice buttons | Core app booking and payments |
| Contact and area | Phone, email, service area map | Profile |

**Editing**

- Left: the list of sections with move up, move down, hide and remove. Add a section opens a library of the sections not yet used.
- Centre: a live preview, switchable between Computer and Phone. Clicking a section in the preview selects it.
- Right, This section: fields for the selected section only.
- Right, Whole site style: pick a trade to get a starting colour (Plumber, Electrician, Carpenter, Painter, Landscaper, Roofer), set a brand colour to match the van or uniform, upload a logo, choose button shape (Square, Rounded, Pill), and turn the sticky Call and Book bar on phones on or off.
- Changes autosave as a draft. Publish makes the draft live. Each publish is a version that can be restored.

**Rules the editor enforces**

- A tradie cannot type a licence or insurance badge. Badges only come from checked documents.
- Reviews cannot be edited, only hidden as a whole section.
- Colour choices are checked for text contrast of at least 4.5:1, and the editor warns when a choice fails.
- No custom HTML, scripts or embeds in phase 1 and 2.

**Freshness**

- Published pages are static. Data that can change for legal or trust reasons (documents, reviews, availability) is refreshed by a webhook from the core app, with a 15 minute maximum cache.
- When a document expires, its badge and the Licensed or Insured tick come off within 15 minutes.
- If the core app is down, the site keeps serving its last good version.

## Template store

Tradies can buy extra site templates for a very low one-off price. Three templates stay free with the website add-on; the store sells the rest.

**What a template is**

- A preset `SiteDocument`: section order, section variants and the theme defaults (type pairing, colours, button shape, photo style).
- It never holds the tradie's content. Business name, services, prices, photos, licences and reviews stay when the tradie switches template, so trying one costs nothing.
- Templates are tagged by trade, so a plumber sees plumbing layouts first.

**How buying works**

1. In Choose a style, a paid template previews with the tradie's own content, live in the editor.
2. Publishing with an unpaid template opens a Stripe Checkout (`mode: payment`) on TradieMate's own Stripe account. This is TradieMate selling to the tradie, so the no-cut rule on customer payments is not affected.
3. Core receives the Stripe webhook and records the purchase as an entitlement for the org (`template:<id>`).
4. Core's outbox sends `entitlements.changed`; the business cache picks it up and publish unlocks. No new sync path is needed.

**Rules (proposed)**

| Rule | Proposal |
| --- | --- |
| Price | One-off, GST included: A$9 for a standard template, A$19 for a premium one |
| Licence | Bought once per organisation, kept for good, usable on that org's site only |
| Without the add-on | The purchase stays on the account and works again when the add-on is back |
| Refunds | Refund on request if the template was never published; consumer-law rights always apply |
| Who makes them | TradieMate only at launch |
| Data | Catalogue, presets and previews in the business database; purchases in core as entitlements |

The store screen and the Choose a style changes get their own UI ADR before any code.

## Custom domains

A tradie connects a domain they already own in four steps, and the site keeps working on its TradieMate address the whole time.

1. **Enter the domain.** For example `davesplumbing.com.au`. We check it is a valid name and not already connected to another site.
2. **Add two DNS records** at their domain provider: one record that points the domain at us, and one TXT record that proves they own it. Both show with Copy buttons.
3. **We check.** Records found, then a certificate is issued for https, then the site is switched on. Each step shows its own status.
4. **Live.** The TradieMate address now redirects to the custom domain.

| State | Meaning | What the tradie sees |
| --- | --- | --- |
| Pending | Domain entered, records not added | The two records to add |
| Verifying | Looking for the records, or issuing the certificate | Each check with Waiting, Checking or Done |
| Active | Records found, https on, site served | Domain live, with the date |
| Error | Records not found after the check, or the certificate failed | What is missing and how to fix it, with Check again |

**Behaviour**

- Checks run on demand and then every 15 minutes for 72 hours. After that the domain stays in Error until the tradie checks again.
- Once active, we re-check DNS daily. If the records are removed, the tradie is emailed and the panel shows a warning. The domain moves to Error after 7 days.
- `www` and the bare domain both work; one redirects to the other.
- Buying domains through TradieMate is out of scope. We link to common Australian providers instead.
- `.com.au` names need an ABN. We remind the tradie, but the registrar enforces it.

The hosting provider for custom hostnames and certificates is not chosen yet. Cloudflare for SaaS custom hostnames is the first option to evaluate.

## Customer links on the tradie's domain

Every link a customer receives uses the tradie's own address when they have one, so a customer who found `davesplumbing.com.au` is never sent to a TradieMate page to track the van, read a quote, pay or leave a review.

| What the tradie has | Link the customer gets |
| --- | --- |
| Free profile only | `tradiemate.site/daves-plumbing/t/8fK2`, with the tradie's name, logo and colour on the page |
| Website add-on, no custom domain | `daves-plumbing.tradiemate.site/t/8fK2` |
| Custom domain active | `davesplumbing.com.au/t/8fK2` |

The same four paths work on every address: `/t/` tracking, `/q/` quote, `/pay/` invoice payment, `/r/` review.

**How it works**

- **Data stays in the core.** Live location, ETA, quotes, invoices and Stripe payments are still handled by the core API. Nothing is copied into the website database.
- **Pages are drawn on the tradie's address.** The published-site server in `business/sites` answers `/t`, `/q`, `/pay` and `/r`. It reads the page data from the core's internal API using the token in the link, and draws it with the site's logo, colour and button shape. The live map is the only part with client JavaScript.
- **The core knows each organisation's public address.** The website service sends `domain.activated` and `domain.removed` to the core as signed webhooks. This is the one event flow from the website service to the core. The core stores the address, and every place that builds a customer link (SMS, email, PDF invoice, QR code) calls one shared function to get it.
- **Payments on a custom domain.** Stripe Elements runs on any domain. Apple Pay and Google Pay need each domain registered with Stripe, so the website worker registers it when the domain becomes active and removes it when the domain is removed.
- **Free profile.** The same pages are served by the core's web app at the TradieMate address, still branded with the tradie's name, logo and colour.

**Rules**

- Tokens are random and unguessable, never an invoice or job number. A tracking link stops working when the job is done. A payment link stops working once the invoice is paid.
- Old links keep working after the add-on lapses or the domain is removed. While the domain still points at us, these paths redirect to the TradieMate address. If the tradie points the domain elsewhere, old links break, so every later reminder and text is built fresh with the current address, never reused.
- Messages can come from a business name instead of a number (an alphanumeric sender ID of up to 11 characters, for example DavesPlumb). Customers cannot reply to those, so it is an opt-in in Settings, and the message always includes the tradie's phone number.
- The page footer names the business and its ABN, says it is an independent business, and credits TradieMate for tracking and payments.

## Business panel

The panel is a web app on its own subdomain where the business runs day to day; the mobile app stays the tool for the person on the job. A business switcher at the top lists every business the person belongs to. Navigation has three groups.

| Group | Screen | Must do |
| --- | --- | --- |
| Run the business | Overview | Money paid this month, split into what is the tradie's and what to keep for BAS, with the next 30 days in and out. Live jobs, today's timeline by person, recent work photos and site visits. A "Needs your attention" list: new enquiries, jobs not given out, overdue invoices, licences ending within 60 days. |
| Run the business | Enquiries | Booking and quote requests from the site, filtered by New, Replied, Quoted, Booked. Shows the message, photos, preferred time and which site it came from. Actions: Add to my jobs, Send a quote, Reply by text. Requests with no reply for 3 days close, and the customer is told. |
| Run the business | Quotes | Quotes split into Not opened and Opened, with age and how many times each was opened. Win rate, value waiting, time to first reply and average won quote. Won and lost this month, with reasons lost. One action nudges every quote older than 5 days. |
| Run the business | Customers | Every customer with search, filters (From website, Repeat, Owing), source, job count, total spent and last job. Detail shows contact, private notes and history. Export CSV. Accepting an enquiry creates the customer. |
| Run the business | Schedule | A week by person. Unassigned jobs sit in a side list and are given out by choosing a free day. A person who cannot take jobs is shown hatched and cannot be picked. Confirmed and waiting jobs look different. |
| Run the business | Payments | Totals for owed, overdue, paid this month with GST, next payout. Invoice list with tradie, status and reminders for overdue ones. Payouts list. Stripe fees this month. Accounting sync status. |
| Run the business | Reviews | Average, count and breakdown by stars. Filters for Needs a reply and by person. Public replies. Automatic review request by text 2 days after a paid invoice, never more than once in 90 days per customer. |
| Website | Traffic | Visits over 7 days, this month or 12 months, compared with the period before. What visitors did: visited, tapped Call, sent a request, became a job, paid online. Where visitors came from, pages viewed, device type. |
| Website | Edit site | The editor described above. |
| Website | Domain | The custom domain flow described above. |
| Business | Insights | Four tabs: Money, Where work comes from, Crew, Repeat work. Described in Insights below. |
| Business | Team | People with role, licence status, jobs this week and last seen. A banner for anyone whose documents block jobs or end within 60 days. A Roles and access tab with the permission matrix and invites. |
| Business | Reports | Revenue, jobs done, average job value and repeat-customer rate for a month, quarter or year. Revenue each week. Revenue by person. GST figures for the current BAS period. Export. |
| Business | Integrations | Connect and disconnect accounting, calendar, Google Business Profile and Facebook. Stripe is required and cannot be disconnected here. |
| Business | Settings | Business details with ABN check, opening hours, invoice payment terms, GST setting. Page title, description, Google preview, search indexing. Two-step sign-in, active sessions, activity log. |
| Business | Plan and billing | Plan and add-ons as one receipt with GST, card on file, next bill date. Add or remove the website, with what happens explained first. |

Every list has an empty state that says what to do next. Every money figure includes GST unless labelled otherwise.

## Insights

The panel screens show what happened. Insights say what it means and what to do next. Each insight is one figure, a comparison, and one action. For example: "Win rate 34%, down from 41%. 4 quotes have waited more than 5 days. Nudge all 4."

**Where insights appear**

- A new Quotes screen under Run the business, between Enquiries and Schedule.
- A new Insights screen under Business, with four tabs: Money, Where work comes from, Crew, and Repeat work.
- The Overview money card. It splits this month's money into what is the tradie's and what to keep for BAS, and shows the next 30 days of money in and out.
- A summary email every Monday at 6 am with last week's total and three things to do this week. It can be changed or turned off in Settings.

**What each insight shows and needs**

| Insight | What it shows | Data we already have | Data still needed |
| --- | --- | --- | --- |
| Profit by job type | Margin, average price, and quoted hours against real hours, by job type | Invoices, job start and finish times | Receipts linked to a job, and a cost rate per person set in Team |
| Keep for BAS | GST collected less GST paid on expenses for the current period, and the due date | Invoices, receipts | Nothing |
| Next 30 days | Expected money in (invoices due, booked jobs) and known money out (super, supplier accounts, BAS) | Invoices, schedule | Regular bills, entered once or read from the accounting sync |
| Quote win rate | Win rate, value still waiting, reasons lost, and win rate by how fast the first reply was | Quotes, enquiries | Whether the customer opened the quote link, and a reason when a quote is marked lost |
| Where work comes from | Enquiries, jobs won and money paid by source, and money by suburb with average drive time | Site traffic, enquiries, invoices, arrival tracking | A source field on jobs the tradie adds by hand |
| Crew | Time paid for by customers, driving time, call-backs and work done, per person | Job times, arrival tracking | A call-back flag on a job |
| Repeat work | Customers due a repeat service, and good customers who have gone quiet | Job history | Which job types repeat and how often, set in the price list |

**Rules**

- Every figure is labelled as an estimate from the tradie's own records. GST and BAS figures also say they are not tax advice.
- Driving and on-the-job time come only from jobs a person started. Nobody is tracked outside a job, and each crew member can see their own figures.
- An insight shows only when there is enough data behind it, for example at least 10 jobs of a type for a margin and 20 quotes for a win rate. Until then the tab says what is missing.
- Texts sent from Repeat work or Quotes follow the same limits as review requests: at most one message per customer in 30 days, always with a way to opt out.

**Which plan gets what (proposed)**

- Every level with the panel: the Quotes screen, Keep for BAS and Next 30 days on Overview.
- Business: the Insights screen, quote win-rate figures and the Monday summary email.

The screens are on the canvas as SiteQuotes, SiteInsights, SiteInsightsLeads, SiteInsightsCrew, SiteInsightsRepeat and SiteDigest.

## Crew

A business is an organisation with members, each member has one role in it, and a tradie member can only be given new jobs while their own documents are in date.

**Roles and access**

| What they can do | Owner | Manager | Tradie |
| --- | --- | --- | --- |
| See every job and customer | Yes | Yes | Own jobs only |
| Give out jobs | Yes | Yes | No |
| Create and send invoices | Yes | Yes | Own jobs only |
| See earnings, payouts and reports | Yes | No | Own figures only |
| Edit the website | Yes | Yes | No |
| Reply to enquiries and reviews | Yes | Yes | Reviews of own work |
| Invite or remove people | Yes | No | No |
| Change bank details, plan and integrations | Yes | No | No |

A business has at least one Owner. Ownership can be passed to another member, who must accept. A Manager does not need trade documents.

**Adding someone: invite by mobile (main way)**

1. An Owner taps Invite a person, enters a mobile number (or an email) and picks Tradie or Manager. The screen shows any change to the bill first.
2. The person gets a text: "Dave Mitchell invited you to Dave's Plumbing on TradieMate" with a link.
3. They sign in or create an account and tap Join Dave's Plumbing. The invite only works for that number or email.
4. A Tradie is asked for their licence, White Card and other required documents. Until checked, Team shows them as Waiting for documents and Schedule will not let anyone give them a job.

Invites expire after 7 days. The Owner can resend or cancel them.

**Adding someone: join code (backup, in person)**

1. An Owner taps Show join code. The app shows a 6-character code, valid for 24 hours, that the Owner can reset at any time.
2. The new person opens the app, taps Join a crew and types the code.
3. This sends a request, not a membership. The Owner gets a notification, picks a role and approves or declines.

**Edge cases**

- **Someone with a solo account joins.** Their profile, documents and past solo jobs stay theirs. Jobs, customers and invoices made for the business belong to the business.
- **Someone leaves or is removed.** They lose access to the business's data straight away. Their account and documents stay. Open jobs return to the unassigned list.
- **One person in two businesses.** Allowed, for subcontractors. They switch business at the top of the panel and app. Each business only sees its own jobs.
- **The last Owner tries to leave.** Blocked until ownership is passed on.
- **A document expires mid-week.** Existing jobs stay assigned and are flagged. New jobs cannot be given to that person.

## Traffic analytics

Traffic is counted without cookies or personal data, so published sites need no consent banner and the numbers are only ever totals.

- **How it counts.** A small first-party script on each published site sends a page view and named actions to the website service. A visit is a hash of IP address, user agent, site and the date, salted with a key that rotates daily and is then discarded. No raw IP is stored.
- **Actions tracked.** Page view, tap on Call, tap on Book, booking request sent, quote request sent, invoice paid. Requests and payments are joined to jobs on the server, not in the browser.
- **Breakdowns.** Source (search engine, typed or bookmarked, social site, the TradieMate profile, other referrer), page, device type, and suburb only when the customer typed one in a form.
- **Storage.** Raw events kept 90 days, then rolled up into daily totals kept for the life of the site. Stored in the website service database, not the core one.
- **Bots.** Known crawlers are dropped by user agent and rate.
- **Not included.** Session recordings, heatmaps, per-person journeys or ad tracking pixels.

## Integrations

Each integration asks only for the access it needs, can be disconnected by the Owner, and is shared by the whole business.

| Integration | What it does | Phase |
| --- | --- | --- |
| Stripe | Card payments and weekly payouts to the business bank account. Required for online payments. | 1 (already in core) |
| Xero | Sends invoices and payments to the books. | 2 |
| MYOB | Same as Xero for MYOB users. | 2 |
| Google Business Profile | Keeps hours and contact details in step, shows reviews. | 3 |
| Calendar (Google, Apple) | Shows jobs with time and suburb only, no customer details. | 2 |
| Facebook page | Posts recent work and reviews when the Owner chooses to. | 3 |
| Webhooks and API | Sends new enquiries and paid invoices to other tools. | Later |

## Security, privacy and compliance

The extension follows the Privacy Act 1988 and the Australian Privacy Principles, and keeps every business's data separate from every other business.

- **Sign-in.** Email and password or mobile code, shared with the core app. Two-step sign-in is required for Owners and Managers and optional for Tradies.
- **Data separation.** Every row in the website service carries an organisation id. Every query is scoped to it, and tests check that one business cannot read another's data.
- **Customer sites.** Served from a separate registrable domain from the app, so a customer site can never read app cookies.
- **Activity log.** Records who did what: publishing, invites, role changes, bank or plan changes, integrations, exports. Kept for 12 months. Only Owners can see it. It cannot be edited or deleted.
- **Data location.** Databases and file storage in an Australian region.
- **Exports and deletion.** The Owner can export customers and invoices as CSV. Closing a business removes its site within 24 hours and deletes its data after 30 days, except records the law requires to be kept. Account deletion in the core app sends an event that removes the person from every business.
- **Licences and trust.** A badge only shows a document TradieMate checked, with the date. Sites carry a footer line saying the business is independent. TradieMate does not employ, supervise or guarantee any tradie.
- **Payments.** Customers pay the business through Stripe. TradieMate never holds the money and never sees full card numbers.

## Phases

Work starts with the decisions in phase 0, and the website add-on ships before any crew features; no dates are set yet.

![Phases: 4 bands, 3 gates, no dates set yet](images/2026-11-28-business-phases.png)

Each phase opens only when the gate before it is met. Later, after phase 3: free-form drag-and-drop layout, webhooks and a public API.

## Open questions

- [ ] Product name. TradieMate clashes with an existing marketing agency, so every name here is a placeholder.
- [ ] Prices for the website add-on and for Business seats, and whether Business includes the website.
- [ ] Own repo, or an isolated folder in the monorepo with shared packages? Proposed: `business/` in the monorepo (see Source code layout).
- [ ] How the website service checks sessions: Better Auth JWT verified with JWKS, or a call to the core session API. Plugin support is unverified.
- [ ] Custom hostname and certificate provider. Cloudflare for SaaS is the first to evaluate.
- [ ] The separate registrable domain for published sites, for example `tradiemate.site`.
- [ ] Published sites: server-rendered from a snapshot in R2, or a static build per site? Server rendering makes the 15-minute badge rule easier.
- [ ] Does `business/panel` keep its own API in Next.js route handlers, or is there a separate Fastify `business/api` like the core?
- [ ] Is a Manager allowed to see earnings? The current draft says no.
- [ ] Can a tradie in two businesses show both on their free profile?
- [ ] Does the Schedule screen move into the core mobile app for Owners as well?
- [ ] How long site content is kept after the add-on lapses. The draft says 12 months.
- [ ] Merge plan for the older website project: what code, templates or customers move across.
- [ ] Which insights go in which plan. The proposal is in Insights.
- [ ] Whether Money launches with margins, which needs receipts linked to jobs and a cost rate per person, or first without them.
- [ ] Template store prices: is A$9 and A$19 one-off right, or a single price, or an all-templates pass?
- [ ] Open the template store to outside designers later, with a revenue share?

## Screen index

All screens are on the [design canvas](https://claude.ai/artifact/DsCAy3nZqV6D1CxzqVQsem), in the rows titled Website service and Business panel. Figures on them are sample data.

| Screen | Canvas board | Interactive |
| --- | --- | --- |
| Your website (app) | SiteIntro | Yes |
| Choose a style | SiteTemplates | Yes |
| Overview | SiteDashboard | No |
| Editor | SiteEditor | Yes |
| Connect a domain | SiteDomain | Yes |
| Plan and billing | SitePlan | Yes |
| Team | SiteTeam | Yes |
| Published site example | SitePublished | No |
| Enquiries | SiteEnquiries | Yes |
| Traffic | SiteTraffic | Yes |
| Settings | SiteSettings | Yes |
| Customers | SiteCustomers | Yes |
| Schedule | SiteSchedule | Yes |
| Payments | SitePayments | Yes |
| Reviews | SiteReviews | Yes |
| Reports | SiteReports | Yes |
| Integrations | SiteIntegrations | Yes |
| Quotes | SiteQuotes | Yes |
| Insights: Money | SiteInsights | Tabs link |
| Insights: Where work comes from | SiteInsightsLeads | Tabs link |
| Insights: Crew | SiteInsightsCrew | Tabs link |
| Insights: Repeat work | SiteInsightsRepeat | Tabs link |
| Monday summary email | SiteDigest | No |
| Sign in with email and password | SignIn | Yes |

Customer links on the tradie's domain: `SiteSms` (the texts a customer receives) and `SiteTrack` (tracking page on `davesplumbing.com.au`). Both are static.

Not drawn yet: invite text message, accept invite, Join a crew with a code, Owner approval, Waiting for documents state.
