# TradieMate — Feature Guide and Product Specification

Nov 27, 2026 · @Khang Vo

## Overview

TradieMate is job, invoice and payment software for independent Australian tradies. It is software only: customers pay the tradie directly through Stripe, and TradieMate does not endorse, vet or refer tradies.

The core promise: open the app, see where to go, what to do and what you will be paid. This guide describes every feature by group, then gives the technical specification and the decisions taken and what is still to check before launch.

**Who it is for.** Sole traders and small crews: plumbers, electricians, carpenters and similar trades, working mostly on mobile, often with poor signal and gloves on.

**Design principles that shape every feature.**

- Readable in sunlight: light theme, warm white background, high contrast.
- Big touch targets: at least 44 px, so they work with gloves.
- Works offline: jobs, invoices, photos and signatures keep working without signal and sync later.
- Australian by default: GST 10% on every invoice, ABN, AUD, Australian privacy law.
- Money is clear: customers see exactly what they pay; tradies see the Stripe fee before they collect.

**Feature groups.**

| Group | What it covers | Main screens |
| --- | --- | --- |
| A. Account and verification | Sign in, join, ABN, licences, insurance, expiry reminders | Sign in, Welcome, Join, Verify, Documents |
| B. Jobs and scheduling | Today view, job list, job detail, new job | Today, Jobs, Job detail, New job |
| C. Quotes and invoices | Quotes, invoices, GST, signature | Quote, Invoice, Invoices, Signature |
| D. Payments and payouts | Tap to pay, payment link, QR, PayID, payout, earnings | Tap to Pay, Pay options, Customer pay, Payout setup, Earnings |
| E. Customer experience | Arrival tracking, booking, public profile | Track, Guide, Home, Profile, Book, Find |
| F. Expenses and tax | Receipts, expenses, tax report, Xero | Expenses, Add expense, Tax report |
| G. Customers, notifications, offline | Customer list, invites, alerts, offline sync | Customers, Invite, Notifications, Offline, Settings |
| H. Website and pricing | Landing page, waitlist, plans | Landing, Offer, Join |

**How to read it.** Each feature entry states what it does, how it behaves and the rules that apply. Anything not yet confirmed is flagged and collected in the last section.

### A tradie's day, start to paid

&#91;embedded content: tradie's day · 8 steps from Today to Paid\]

Notes, photos and parts from the job carry into the invoice, and the invoice carries through signature, payment and Xero. Slide to start is the step that switches on the customer's live tracking.

## Group A: Account, onboarding and verification

A tradie can sign up in minutes, start taking jobs straight away, and keep their licences and insurance current in one place.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Welcome | First screen: what the app does, then Sign in or Join. | Shown once per install; no account needed to read it. |
| Join | Creates the account: name, mobile number, email, ABN. | Mobile number is verified by SMS code. ABN is checked on entry. |
| Sign in | Returns the tradie to their account. | SMS code, Google, Apple, or email and password; session stays signed in on the device. |
| ABN | Links the business to its Australian Business Number. | Required before invoices can be issued. Shown on every invoice. |
| Verify | Step-by-step checklist: licence, insurance, ID. | Each step shows Verified, Pending or Needs action. |
| Ready for jobs | A checklist and score (for example 4 of 7 ready) covering ABN, GST registration, trade licence, public liability, White Card, police check and payout account. | Reached from the Profile header. Shows the next step and links straight to the item that needs fixing. Uses the same document status as Documents, so an expired item pauses new jobs and says so. |
| Documents | Stores the trade licence, public liability insurance and White Card, plus an optional police check. | Each document has an expiry date and a photo or PDF. |
| Expiry reminders | Warns before a document lapses. | Amber warning at 60 days, red at expiry. Reminders by push and SMS. |
| Account and Settings | Business name, logo, address, payment settings, notifications. | Changing bank details needs re-verification. |

**Verification policy.** TradieMate stores and displays the tradie's own documents. It does not guarantee a licence is valid, and it does not endorse any tradie. The customer-facing profile shows only what the tradie has uploaded and marked as current, labelled as supplied by the tradie.

**Edge cases.** If the trade licence, public liability insurance or White Card lapses, new job requests are paused and the badge is hidden from the public profile until it is renewed; existing jobs, invoices and payments keep working and a red banner explains why. A lapsed police check never pauses jobs. Signing in on a second device keeps jobs and invoices in sync.

## Group B: Jobs and scheduling

The Today screen answers one question: where do I go next, and what is it worth.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Today | Home tab. Greeting, date, sync status, three stats (jobs today, pending, estimated earnings), a large Next job card, then Later jobs. | Next job card is the biggest element. Sync status (Online, Syncing, Offline) is always visible. |
| Next job card | Job name, time, suburb, and a Start navigation button. | Opens the phone's maps app with the address. |
| Jobs | Full list with filters by status and date. | Statuses: Scheduled, On the way, In progress, Completed, Invoiced, Paid. |
| Job detail | Customer, address, one-tap Call and SMS, map snippet, notes, photos, parts checklist. | Notes and photos work offline and upload when signal returns. |
| Slide to start | Slide control that tells the customer the tradie is on the way. | Slide, not tap, to prevent accidental starts. Starts arrival tracking (Group E). |
| Mark arrived | Ends tracking and notifies the customer. | Also triggers automatically when the tradie is within about 100 m of the address. |
| New job | Creates a job: customer, address, date and time, description, optional price. | Customer can be picked from the list or added on the spot. |
| Photos | Before and after photos attached to the job. | Compressed on device; queued while offline. |
| Parts checklist | Items needed and used, with quantity and cost. | Used items flow into the invoice as line items. |

**Rules.** A job belongs to exactly one tradie and one customer. Completing a job prompts the tradie to create an invoice, and the job's notes, photos and parts carry across.

## Group C: Quotes and invoices

A tradie can quote before the job and invoice on site, with GST worked out for them.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Quote | Builds a priced quote from labour and parts lines and sends it to the customer. | Customer accepts by link; acceptance creates or confirms the job. |
| Invoice | Labour and parts lines, GST, total, due date, ABN and payment options. | Created from a job in one tap; works offline. |
| GST | Adds 10% automatically. | GST is total divided by 11 when prices include GST. All amounts stored as integer cents. |
| Tax invoice | Meets Australian tax invoice wording and fields. | Shows ABN, date, description, GST amount and total. |
| Signature | Customer signs on the tradie's phone to confirm the work. | Signature image stored with the invoice; works offline. |
| Invoices list | All invoices with status and totals. | Statuses: Draft, Sent, Viewed, Paid, Overdue. Filter and search by customer. |
| Money owed | One list of unpaid invoices and quotes with no reply, with the total owed and a Remind button. | Overdue invoices show days overdue. Reminders go only to the customers the tradie selects, by SMS or email. |
| Snap a docket | Photo of a paper docket or invoice that becomes a draft record: customer, phone, job date, total and GST. | Saved as Unpaid invoice, Paid or Quote. Anything the app is unsure of is flagged to check, and nothing is saved until the tradie confirms. |
| Send | Sends the invoice by SMS or email with a pay link. | Customer sees the amount, GST and Pay button. |
| Xero sync | Pushes the invoice to Xero after it is sent. | Optional; see Group F. |

**Rules.** An invoice cannot be edited once it is sent or paid; a mistake is fixed by a credit note and a new invoice. Invoice numbers are sequential per tradie with no gaps.

## Group D: Payments and payouts

The customer pays the tradie before the tradie leaves, and the money goes to the tradie's own bank account through Stripe. TradieMate does not hold funds.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Tap to pay | Customer holds a card, phone or watch near the top of the tradie's phone. | In-person card payment; no extra hardware. |
| Payment link | Sends an iMessage or SMS style link to the customer's phone. | Link opens the Customer pay page; works with Apple Pay and Google Pay. |
| QR code | Shows a QR code on the tradie's screen for the customer to scan. | Opens the same Customer pay page. |
| PayID | Bank transfer option shown on the invoice. | Marked paid when the tradie confirms or the bank feed matches. |
| Cash | Tradie records the cash received on the invoice; the app shows the change to give back. | Marks the invoice Paid and sends a receipt. No card fee; GST is still included. Counts in Earnings, GST and the tax report like any other payment. A paid invoice cannot be edited or deleted; mistakes are fixed with a credit note. |
| Pay options | One screen where the tradie picks how to collect. | Shows the invoice total and the fee before collecting. |
| Customer pay page | Mobile web page: invoice summary, GST, total, Pay button. | No app or account needed. Receipt emailed after payment. |
| Fee transparency | Shows the total, the Stripe fee, the TradieMate fee and the amount to the tradie's bank. | Example: $286.00 less $5.02 Stripe fee less $0.00 TradieMate fee gives $280.98. |
| Payout setup | Connects the tradie's bank account via Stripe. | Required before the first card payment. Bank details are held by Stripe, not TradieMate. |
| Earnings | Totals by week, month and year, pending payouts, paid invoices. | Figures exclude GST where the tradie needs them for BAS. |

### Where the money goes

&#91;embedded content: money flow · card and PayID to the tradie's bank\]

The $5.02 gap between $286.00 and $280.98 is Stripe's fee on the example invoice; TradieMate never holds the funds. TradieMate takes no cut of payments, so its fee is $0.00 (see Decisions and assumptions).

**Stripe fees (Australia).** Standard domestic cards are 1.65% plus A$0.30 online, and 1.65% plus A$0.10 in person, from 1 October 2026. International and some wallet cards cost more. The fee shown in the app is calculated from Stripe's published rates and is an estimate until the payment settles.

**Cash.** Cash is legal, but it is still income and still carries GST, so the app records it like every other payment. There is no off-the-books mode: every cash payment gets a receipt, invoice numbers have no gaps, and the amount flows into the tax report. The ATO requires [all business income, including cash, to be reported](https://www.ato.gov.au/businesses-and-organisations/small-business-newsroom/our-focus-on-omitted-income-expenses-and-gst-credits). Cash wording shown to tradies should be reviewed by an Australian accountant before launch.

**Rules.** A paid invoice moves to Paid automatically. Refunds are made from the invoice, return to the customer's card, and create a credit note.

## Group E: Customer experience

Customers see where their tradie is, who is coming, and what the tradie has told TradieMate about themselves. No customer app install is needed.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Arrival tracking | Customer opens a link and sees a live map, the tradie's van and an ETA such as "8 mins away". | Starts when the tradie slides to start; ends on arrival. Location is shared only during this window. |
| Arrival alerts | SMS to the customer when the tradie is on the way and when they arrive. | Sent through Twilio; customer can reply STOP. |
| Tradie card | Name, photo, vehicle and plate number, rating. | Helps the customer recognise the right person at the door. |
| Guide | Short walkthrough shown to a customer on first use. | Explains tracking, paying and how to contact the tradie. |
| Customer home | A customer's jobs, quotes and invoices with one tradie. | Accessed by link; no password. |
| Public profile | Tradie's page: photo, trades, service area, reviews, documents they have supplied. | Visible only if the tradie turns it on. Documents are labelled as supplied by the tradie. |
| Book | Customer requests a job from a tradie's profile. | Request lands in the tradie's notifications to accept or decline. |
| Find a tradie | Search by trade and suburb. | Lists only tradies who have chosen a public profile. Listing is not an endorsement. |
| Reviews | Customer rates the job after payment. | Tradie can reply once. |

**Privacy.** The tradie's live location is visible only to the customer on that job, only while tracking is on, and the link expires after the job closes. See the technical specification for retention.

## Group F: Expenses and tax

Everything a tradie earns and spends is already in the app, so tax time is a report, not a shoebox.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Expenses | List of costs by category and date, with receipt photos. | Works offline. Categories match common tradie deductions. |
| Add expense | Photo of a receipt, amount, supplier, category, job link. | GST on the receipt is captured separately so it can be claimed. |
| Tax report | Financial year summary: income, expenses, GST collected, GST paid, estimated GST payable. | Built from invoices, payments and expenses. Exportable as PDF or CSV. |
| BAS figures | GST collected and GST paid per quarter. | Gives the numbers a tradie or accountant needs for the BAS. TradieMate does not lodge the BAS. |
| Deadlines | Next BAS date with a GST estimate from the tradie's own invoices and receipts, plus super, vehicle registration, insurance renewal and end of financial year. | Reminders 14, 7, 3 and 1 days before each date. The GST figures are an estimate, not tax advice. Tradies can add their own deadlines. TradieMate does not lodge the BAS or pay anything on the tradie's behalf. |
| Xero sync | Sends invoices, payments and expenses to Xero. | Connected by Xero sign-in. Runs in the background; failed syncs are retried and shown in the app. |
| Accountant share | Sends the report to an accountant by email. | Read-only link or PDF. |

**Notice shown on the report.** "This is an estimate based on your payment history. It is not tax or legal advice. Check your figures with a registered tax agent." The notice appears on the screen and on every export.

**Rules.** Amounts are stored in integer cents. The financial year runs 1 July to 30 June.

## Group G: Customers, notifications and offline

The tradie keeps their customer list, hears about what matters, and keeps working when the signal drops.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Customers | List of customers with address, contact, job history and total paid. | Search by name, phone or suburb. Edit and notes per customer. |
| Invite | Invites a customer or another tradie to the app or a payment page. | Sent by SMS or share sheet. Customer consent is recorded. |
| Notifications | Job request, job reminder, payment received, invoice viewed, new review, document expiring, sync result. | Unread shown with a dot. Job requests have Accept and View buttons inside the notification. |
| Notification settings | Chooses push, SMS and email per type. | Payment and document alerts cannot be fully switched off. |
| Knock-off | Quiet hours on working days: notifications pause from a chosen time, customers get an automatic reply, and an optional morning summary arrives. | Urgent messages still ring. Payment and document alerts still come through, as in Notification settings. |
| Offline mode | Jobs, customers, invoices, photos and signatures work without signal. | Everything is saved on the device first. |
| Sync | Sends queued changes when signal returns. | Indicator: Online (green dot), Syncing, Offline (amber dot). Last write wins for notes; invoices are never overwritten. |
| Settings | Business details, bank, notifications, privacy, sign out. | Account deletion is available in the app. |

**Offline limits.** Card payments, Xero sync and live tracking need signal. In that case the app says so and keeps the invoice ready, with the payment link sent once back online.

## Group H: Website and pricing

The website explains the app in a few screens, shows what a customer pays, and collects the waitlist while the apps are launching.

| Feature | What it does | Rules and behaviour |
| --- | --- | --- |
| Landing page | Hero, what the app does, phones, arrival tracking, getting paid, tax time, how it works, pricing, FAQ. | Paper-grid and receipt visual style; short copy; App Store and Google Play badges link to the waitlist. |
| Join | Waitlist form: name, mobile, trade, suburb. | Confirms by SMS; consent to contact is recorded. |
| Offer | Page explaining the launch offer and how to claim it. | Explains the founding price: $19 a month, kept while subscribed, for tradies who join in the first 3 months after launch. The Offer and Landing designs still show 50% off and need updating. |
| Find and public profile (web) | Customer-facing search and tradie pages. | Same rules as Group E. |

**Plans.**

| Plan | Price | Includes |
| --- | --- | --- |
| Free | $0 | Up to 30 jobs a month, invoices with GST, card payments through Stripe by link or QR, works offline |
| Solo | $29 a month, or $19 a month founding price | Unlimited jobs and invoices, tap to pay on site, live arrival tracking, Xero sync, expenses, receipts and tax report, licence and insurance reminders, 7-day free trial |
| Team | Coming soon | Multiple tradies, shared job board, admin view |

**Payments cost.** Stripe's fee is passed through at cost; the pricing page shows a worked example. All plan prices are GST inclusive unless stated otherwise.

## Technical specification

The system is a React Native mobile app and a Fastify API that handles sign-in with Better Auth, a managed Postgres database, and Cloudflare R2 for files, with Stripe for money, Firebase for push, and Twilio for SMS. Supabase is no longer used.

&#91;embedded content: system architecture · 2 clients, 1 backend, 5 services\]

The API is the single entry point for the tradie app and the customer web pages; Xero sync runs as background jobs that retry on failure.

### Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Mobile app | React Native (CLI, not Expo) | iOS and Android from one codebase. |
| Offline store | WatermelonDB | Local-first; queued writes sync when online. |
| API | Fastify v5 | REST, JSON, versioned under /v1. |
| Database access | Drizzle ORM | Typed queries and migrations. |
| Database | Managed Postgres (Railway or Neon) | Plain Postgres through Drizzle, so the provider can change by changing the connection string. The region must be in Australia to keep the data promise; not yet confirmed. |
| Sign-in | Better Auth, running inside the API | SMS code (Twilio, rate limited through Redis), Google, Apple, and email with password. Sessions are checked by the API on every request. |
| File storage | Cloudflare R2 | Documents, receipts, job photos, signatures. R2 does not read documents, so document scanning uses AWS Textract. |
| Push | Firebase Cloud Messaging | Job, payment and document alerts. |
| SMS | Twilio | Arrival alerts, sign-in codes, payment links. |
| Payments | Stripe (Connect for payouts, Terminal-style tap to pay) | Customer pays the tradie's connected account. |
| Accounting | Xero API via BullMQ jobs | Background sync with retries. |
| Maps | Google Maps | Navigation hand-off, live tracking, service area. |

### Data rules

- Money is stored as integer cents, never floats; currency is AUD.
- GST is total divided by 11 when prices include GST, rounded to the nearest cent, and computed on the server.
- Invoice numbers are sequential per tradie with no gaps; sent and paid invoices are immutable.
- Every row belongs to one tradie account; the API filters every query by the signed-in tradie, and Postgres row-level security is added as a second layer where it can be configured.
- Deleted customers are anonymised, not removed, when invoices reference them.
- Timestamps are stored in UTC and shown in the user's local time zone.

### Key API endpoints

| Endpoint | Purpose |
| --- | --- |
| POST /v1/auth/otp, POST /v1/auth/verify | Send and check the sign-in code |
| GET, POST /v1/jobs, PATCH /v1/jobs/:id | List, create and update jobs |
| POST /v1/jobs/:id/start, POST /v1/jobs/:id/arrive | Start and end arrival tracking |
| POST /v1/quotes, POST /v1/invoices | Create quotes and invoices |
| POST /v1/invoices/:id/send | Send an invoice with a pay link |
| POST /v1/payments/intent | Create a Stripe payment for an invoice |
| POST /v1/webhooks/stripe | Mark invoices paid, record fees and payouts |
| GET /v1/reports/tax?fy=2026 | Financial year tax report |
| POST /v1/sync | Receive queued offline changes |
| GET /v1/track/:token | Customer tracking page data |

### Security and privacy

- Compliance with the Privacy Act 1988 and the Australian Privacy Principles; data held in Australia (database and file region still to confirm).
- Card and bank details are handled by Stripe; TradieMate never stores card numbers or bank account numbers.
- Live location is collected only while tracking is on, shared only with the customer on that job, and deleted 30 days after the job closes (to confirm).
- Tracking and pay links use random tokens that expire after the job closes.
- SMS follows the Spam Act 2003: consent recorded, every promotional message has an opt-out.
- Sign-in codes expire after 10 minutes and are rate limited.

### Performance and reliability targets

| Measure | Target |
| --- | --- |
| App cold start to Today screen | Under 2 seconds on a mid-range phone |
| Invoice created offline | Saved in under 500 ms, synced within 30 seconds of signal |
| Live location update | Every 10 seconds while tracking |
| Payment confirmed in app | Within 5 seconds of Stripe's webhook |
| API availability | 99.9% monthly |

## Decisions and assumptions

These were open questions. Each now has a working decision, so design and copy can move on. The last column is what still has to be checked before launch.

| Topic | Decision | Check before launch |
| --- | --- | --- |
| Pricing offer | One paid plan at launch: Solo at $19 a month for founding members, kept for as long as they stay subscribed, then $29 for new customers. The 50% off first 3 months offer and the $39 Pro plan are dropped from launch. | Update the Offer page and the project master document to match. |
| Platform cut | TradieMate takes no cut of payments. Revenue comes only from the subscription, so a customer's payment carries only Stripe's fee. | None. Revisit only if a payments revenue share is ever proposed. |
| Fees shown to the tradie | Show Stripe's fee as an estimate ("about"), read from one setting rather than typed into each screen. Tap to pay and wallets use the in-person estimate until Stripe says otherwise. | Confirm tap to pay and wallet rates with Stripe. |
| Stripe rates date | The 1.65% card rate applies from 1 October 2026, and screens say so. | Re-check Stripe's pricing page in launch week. |
| Plan contents | Free: up to 30 jobs a month, invoices with GST, card payments through Stripe by link or QR, offline mode, the Ready for jobs checklist and Deadline dates. Solo: unlimited jobs and invoices, tap to pay on site, live arrival tracking, Xero sync, expenses with receipts, the tax report with BAS estimate, Knock-off and Money owed. Prices include GST. 7-day Solo trial, no card needed. | Update the web Pricing section (it shows 10 jobs and 5 invoices) and the master document. Test the 30 job limit with early users. |
| Expired documents | A lapsed trade licence, public liability insurance or White Card pauses new job requests and hides the badge. The police check is optional and never pauses jobs. A Checked label means TradieMate saw a current document in the tradie's name, not that the licence is valid. | Change the Documents, Ready for jobs and Notifications designs, which show the police check as the blocker, and replace the Landing line about checking documents before a profile goes live. |
| Fee on Pay options | The Pay options and Tap to Pay screens show the total, the Stripe fee and the amount to the bank before the tradie collects. Tap to pay uses the in-person estimate ($4.82 on $286.00); links and QR use the online estimate ($5.02). | Add the fee lines to the Pay options and Tap to Pay designs; today they show only the total. |
| Payment link domain | A short branded domain owned by the product and separate from the marketing site, for example pay.\<domain>. Final once the name is cleared. | Register it after the name check. |
| Location retention | Location is shared only while a commute is active and deleted 30 days after the job closes, automatically. | Confirm with privacy advice. |
| Name | Keep TradieMate as the working name. Search trademarks (IP Australia) and domains before any public launch, and keep two backup names ready. | Do the search before launch copy goes out. |
| Landing page structure | Approve consolidating 14 sections into 10. | Apply it in the website design. |
| Placeholder content | Remove placeholder testimonials until real customers have given quotes. No invented reviews or numbers. Replace footer and company details with real ones. | Replace before launch. |
| Legal wording | Keep the tax notice as "an estimate, not tax advice". Terms, verification policy and tax wording go to a lawyer. | Lawyer review before launch. |
| Cash payments | Cash is recorded like any other payment, with no off-the-books option. No cash-on-hand balance at launch. | Accountant review of the cash wording. |
| Deadlines and Ready for jobs | Ready for jobs is on Free because it guides onboarding. Deadline dates are on Free; the BAS GST estimate is on Solo. Default deadlines: BAS, super, vehicle registration, insurance renewal, end of financial year. Super and tax set-aside stay as reminders only. | Confirm the default list with an accountant. |
| Hosting and sign-in | Supabase is fully removed. Sign-in is Better Auth, files are on Cloudflare R2, and the database is a managed Postgres. Existing accounts move over by mapping old user IDs to new ones; email-and-password users reset their password once, because the old hashes cannot be exported. | Pick the database host (Railway stays always on; Neon can cold start) and confirm an Australian region. R2 location hints are not a guarantee, and Textract has its own region, so check both before the Landing line about Australian data centres stays. Test all four sign-in methods on staging before cutting over. |

*Sources: Stripe, [Updates to card pricing in Australia from October 2026](https://support.stripe.com). Feature list built from the TradieMate app and website designs and the Tradie App master context file.*
