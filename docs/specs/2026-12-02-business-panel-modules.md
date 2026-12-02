# Business Panel: module specification

Status: DRAFT (needs human review)
Date: 2026-12-02
Scope: UI behaviour and data for the 8 Panel modules in `tradie-mate-business/panel`
Sources: `docs/design/Site*.dc.html` (OS-style boards), `docs/specs/2026-12-02-business-panel-api.md`
Related: ADR-0015 (scope freeze), ADR-0017 (launch sequence)

## 1. Purpose and boundaries

The Panel is the browser control panel for a tradie who runs the business from a computer: see money, answer enquiries, run the schedule, manage the website. The mobile app stays the tool for the job site. The Panel never replaces it.

In scope: what each module shows, what the user can do, rules, empty and error states, and which data it needs.
Out of scope: endpoint design (see the Panel API spec), visual design (see the boards), and billing internals.

Module count is a spec grouping. The sidebar in the boards keeps its three groups (Run the business, Website, Business), and each module maps onto it as shown below.

| # | Module | Sidebar entries | Phase |
|---|---|---|---|
| 1 | Home | Overview | Core |
| 2 | Inbox | Enquiries, Reviews, Customer texts | Core |
| 3 | Work | Quotes, Schedule, Customers | Core |
| 4 | Money | Payments, Reports | Core |
| 5 | Website | Edit site, Domain, Templates, Traffic | Core |
| 6 | Team | Team | Should have |
| 7 | Account | Settings, Integrations, Plan and billing | Should have |
| 8 | Insights | Insights (Money, Where work comes from, Crew, Repeat work) | Deferrable |

Phase follows ADR-0017. Core ships at launch. Insights is deferrable under ADR-0015 because it adds four screens.

## 2. Global rules (apply to every module)

- Shell: sidebar 224px, toolbar 52px, 13px text, controls 28 to 30px, grouped lists radius 10. Forest green accent on neutral gray. Use `--tm-*` tokens only.
- Money is shown in AUD with GST stated. Say "GST included" or "ex GST" next to any total. GST is 10%.
- Dates use Australian format and the business timezone, for example "Mon 1 Dec".
- Language is plain and active. Name things by what the tradie understands: "Owed to you", not "Accounts receivable".
- Every list has four states: loading, empty (with the next action), error (what failed and how to retry), and filled.
- Destructive or customer-visible actions (send, publish, delete, refund) need a confirm step that names the effect.
- A tradie with an expired required licence cannot be given gas, drainage or electrical jobs. Any screen that assigns a person must enforce this (Work, Team).
- Roles: Owner sees everything. Crew sees Home, Work and their own jobs. Money, Insights, Team and Account are Owner only unless Team settings grant more.
- Accessibility: visible focus, labelled controls, keyboard operable, reduced motion respected, contrast AA.
- Offline: the Panel is online only. The app handles offline work. Show a clear banner if the connection drops, and keep unsaved form input.

## 3. Module 1: Home

Purpose: one screen that answers "how is the business going today" and "what needs me now".
Board: SiteDashboard. Also the Monday email (SiteDigest).

Content:
- Toolbar greeting with date and a count of jobs today. Primary action: New job.
- Four money tiles: Paid this month (with change on last month), Owed to you (with overdue amount), Next 30 days (expected, minus going out), Keep for BAS (GST set aside, and the remainder that is the tradie's).
- Today list, with a Week view toggle. Each row: time, job, suburb, person, status (Done, On site now, Next, Waiting on reply, ETA).
- Website card: visits this month, booking requests, last published.

Rules:
- "Keep for BAS" is GST collected minus GST on expenses for the current BAS period. It is guidance, not tax advice. Show "guide only".
- "Next 30 days" is labelled expected, not promised.
- Status "On site now" comes from the app's arrival event, not a manual toggle.

Monday summary email (SiteDigest):
- Sent Monday morning to the owner. Shows paid last week, jobs done, still owed, keep for BAS.
- Up to three suggested actions, each with one button (for example Call Tom, Text all 14, Remind Minh). Each action must link back into the Panel with the item preselected.
- Footer: open the Panel, change or stop these emails. Respect unsubscribe immediately.

Empty state: a new business with no jobs sees a short checklist (add a job, connect payouts, publish the site).

Data needed: money summary, today's jobs, website stats, digest suggestions.

## 4. Module 2: Inbox

Purpose: never miss a customer. Everything customers send you in one place.

### 4.1 Enquiries (SiteEnquiries)
- List of website and profile enquiries with name, suburb, job type, received time, and status (New, Replied, Quoted, Booked, Lost).
- Detail pane: message, photos, contact details, and actions: Reply by text, Call, Create quote, Book a job, Mark lost.
- Time to first reply is measured and shown in Quotes (section 5.1).

Rules:
- A new enquiry notifies the owner by push (app) and optionally by email.
- Creating a quote from an enquiry copies the customer, address and job type.
- Spam can be marked and is hidden after 30 days.

### 4.2 Reviews (SiteReviews)
- Header: average rating and review count. List of reviews with reply and "show on website" toggle.
- Share a review link. Ask automatically: a text goes out 2 days after a paid invoice. The owner can turn this off.
- Replies are public. Show a preview before posting.

### 4.3 Customer texts (SiteSms)
Read-only list of the templates the system sends, with a live preview. Texts do not support replies, so every text includes a link to the page that handles the next step.
- Booking confirmed (link to the booking page)
- On the way (link to live tracking)
- Invoice ready (link to pay by card)
- Review request (link to the review page)

Rules:
- Templates are editable text with variables (name, time, link). Keep each under one SMS segment where possible, and show the segment count.
- Sender name is the business name.
- Do not claim a text can be replied to.

Data needed: enquiries, reviews, message templates, delivery status.

## 5. Module 3: Work

Purpose: win the job, schedule it, and know the customer.

### 5.1 Quotes (SiteQuotes)
- Four stats: win rate this month, waiting on a yes (amount and count), time to first reply, average won quote.
- Groups: Not opened, Opened, Won, Lost. Each row: customer, job and suburb, amount, sent age, a short hint (for example "Opened 3 times", "Text went to this number. Try a call").
- Actions: New quote, Price list, Nudge older quotes (those sent more than 5 days ago), Resend, Mark won or lost.
- "Fast replies win" card shows win rate by reply speed (within 1 hour, same day, next day or later).

Rules:
- Quotes show GST. Price list items carry a unit, price and GST flag.
- A nudge sends a text through the same templates engine and logs it on the quote.
- Opened counts come from the public quote page views. Do not show them to the customer.

### 5.2 Schedule (SiteSchedule)
- Week view with Day and Week toggle, one lane per person. Job cards by status: Confirmed, Waiting for the customer, Cannot take jobs (blocked time).
- Actions: New job, drag to move or reassign, click for detail.

Rules:
- Moving a job asks whether to text the customer.
- Assigning a person without a valid licence for the trade shows a block with the reason and a way to pick someone else.
- Show travel time between jobs.

### 5.3 Customers (SiteCustomers)
- Table: Customer, Source, Jobs, Spent, Last job. Search, filter by source, Export CSV, Add customer.
- Detail: contact, addresses, jobs, quotes, invoices, notes, texts sent.

Rules:
- Source is recorded when the customer is created and feeds Insights (section 9.2). Offer "Not recorded" rather than guessing.
- Export CSV must respect the Privacy Act 1988 and be owner only.

Data needed: quotes, jobs, people, customers, sources, price list.

## 6. Module 4: Money

Purpose: get paid, keep GST aside, and give the accountant what they need.

### 6.1 Payments (SitePayments)
- Four tiles: Owed to you (count), Overdue (count), Paid this month (GST included), Next payout (amount, date, account ending digits). Xero sync status line.
- Tabs or sections: Invoices, Money in, Payouts.
- Actions: New invoice, Send reminder, Mark paid (cash), Export for accountant.

Rules:
- GST is calculated automatically on every line and shown as a total. The tradie never types GST.
- Customers pay the tradie directly, not TradieMate. The public pay page says so.
- Overdue means past the due date. Reminders are texts through the templates engine and are logged.
- Xero sync runs after an invoice is sent or paid. Show the last sync time and any failure with a retry.
- Refunds need a confirm step with the amount.

### 6.2 Reports (SiteReports)
- Period toggle: This month, This quarter, This year. Export.
- Tiles: Revenue, Jobs done, Average job, Repeat customers, each with change against the previous period.
- Revenue each week (13 weeks, GST included). By person.
- BAS helper for the current quarter: sales (GST included), GST collected, GST on expenses, GST to pay so far.

Rules:
- BAS figures are a guide for the tradie and the accountant, not a lodged return.
- Export formats: CSV and PDF.

Data needed: invoices, payments, payouts, expenses, GST totals, Xero status.

## 7. Module 5: Website

Purpose: a simple site that books jobs and takes payment. This is a paid add-on ($15 a month, GST included, cancel any time). The free profile stays either way.

Boards: SiteIntro (upsell), SiteTemplates, SiteTemplateStore, SiteTemplatePreview, SiteTemplateBuy, SiteEditor, SiteDomain, SitePublished (public site), SiteTraffic.

Flow: Intro, Choose a starting point (step 1 of 3), Edit, Domain, Publish.

- Intro: shows what they get (your look, your web address, bookings and payments as now) and the price. Primary: Set up my website.
- Templates and store: browse, preview, and buy paid templates. Show what the current site uses. Buying a template needs a price with GST and a confirm step.
- Editor: edit words, photos, services and prices, service area, and show or hide sections. Live preview. Save draft and Publish are separate.
- Domain: connect a custom domain (for example davesplumbing.com.au). Show the DNS steps in plain language and the current check status. Free subdomain works until then.
- Published site (public): licence and insurance badges with "Checked" dates, services with prices, recent work, reviews, a Book a job form, a Pay an invoice box, service area, and ABN.
- Traffic: where visitors come from, pages they look at, devices, visits this month, booking requests.

Rules:
- The public site shows only credentials that are verified and unexpired. An expired licence badge disappears automatically.
- Booking requests land in Inbox as enquiries with source "Your website".
- Publishing is a customer-visible action and needs a confirm step. Show "Last published".
- Pay an invoice on the public site must say the payment goes to the tradie.
- Do not collect card data on the site itself. Use the payment provider's hosted fields.
- Analytics must not store personal data without consent and must follow the Privacy Act 1988.

Data needed: site, sections, templates, purchases, domain status, publish state, visit and booking counts.

## 8. Module 6 and 7: Team and Account

### 8.1 Team (SiteTeam)
- List of people with role, trade, licence status, and last active. Invite a person.
- Detail: licences and documents with expiry, jobs assigned, permissions.

Rules:
- Invitations expire after 7 days and can be revoked.
- Required documents: trade licence, public liability insurance (owner), White Card. Show Verified, Expiring soon (within 60 days) and Expired.
- An expired required document blocks assignment of the matching job types (see section 2). Show who is affected and which jobs.
- Removing a person keeps their past jobs and invoices.

### 8.2 Settings (SiteSettings)
- Business profile (name, ABN, address, phone, logo), service area, trading hours, payout account link, notification preferences (push, email, Monday email), and customer text sender name.
- ABN is checked on save. Changing payout details needs re-authentication.

### 8.3 Integrations (SiteIntegrations)
- Connect and disconnect Xero, Stripe (and Square later), Google (reviews and maps), and others the boards list. Each shows status, last sync, and what data moves.
- Disconnect explains the effect before confirming.

### 8.4 Plan and billing (SitePlan)
- Current plan, add-ons (Website $15 a month), usage, invoices from TradieMate, payment method, cancel.

Rules:
- Prices show GST included.
- Cancelling the Website add-on unpublishes the site at the end of the paid period. The free profile stays.
- Plan and billing and payment methods are owner only.

Data needed: people, documents, business profile, integration state, subscription.

## 9. Module 8: Insights (deferrable)

Purpose: decisions, not reports. Four tabs under one header with a period toggle (This month, Last 90 days, This year): Money, Where work comes from, Crew, Repeat work.

### 9.1 Money (SiteInsights)
- Profit for the period: margin, profit, materials, labour, profit per job, profit per hour on the job.
- Next 30 days: coming in, going out, set aside for BAS, week by week.
- Profit by job type: jobs, average, margin, quoted hours against real hours.

### 9.2 Where work comes from (SiteInsightsLeads)
- Enquiries that turned into money by source: Jobs, Won, Paid. Sources include Google search, own website, past customers, referrals, Facebook, directories, Not recorded.
- Paid work by suburb with average drive from base.
- A short plain-language note per finding (for example which source to cut).

### 9.3 Crew (SiteInsightsCrew)
- Per person: share of time paid for by customers, hours on the job, driving and other, work done, call-backs.
- Notes for the owner (driving share, licence expiry effect) with a button to the schedule or a nudge.

### 9.4 Repeat work (SiteInsightsRepeat)
- Customers who came back (rate and trend), repeat work this quarter, work due in the next 60 days.
- Work that is due: recurring jobs (for example yearly backflow test, annual gas check, six-weekly grease trap) with a one-tap text to all affected customers.
- Good customers gone quiet: high spenders with no job in 12 months or more.

Rules:
- Every figure states its period and whether GST is included.
- Show "Not counted yet" where data is missing. Never estimate silently.
- Profit uses recorded materials and labour only. If cost data is incomplete, say so on the tile.
- Mass texts to customers need a preview, a recipient count and a confirm step. Respect opt-outs and the Spam Act 2003.

Data needed: jobs with costs and hours, invoices, sources, suburbs, recurring-work definitions.

## 10. Cross-module dependencies

| Needed by | Needs | Why |
|---|---|---|
| Home, Money, Insights | Invoices and payments | All money figures |
| Work (Quotes) | Inbox (Enquiries) | Create a quote from an enquiry |
| Website | Inbox | Booking requests become enquiries |
| Website (public) | Team documents | Show only verified credentials |
| Work (Schedule) | Team documents | Block unlicensed assignment |
| Inbox, Work, Money | Customer texts | One templates engine for all texts |
| Money | Integrations (Xero, Stripe) | Sync and card payments |
| Insights | Customers (source) | Where work comes from |

Build order that respects these: Money data and Customers, then Work, then Inbox, then Home, then Team and Account, then Website, then Insights.

## 11. Open questions

1. Reviews: are Google reviews imported, or only reviews collected through TradieMate?
2. Quotes: can a customer accept online, and does acceptance require a signature?
3. Crew role: which of Money and Reports (if any) may a crew member see?
4. Website add-on: does cancelling remove a bought template, or keep it?
5. Insights: is the profit view in launch scope, or does it wait for cost capture in the app?
6. Mass texts: who pays for SMS segments beyond the plan allowance?
7. Settings: can the owner change the ABN after the first payout?
8. Sidebar: should Reviews and Reports sit under their modules, or stay where the boards place them?

## 12. Acceptance for this spec

- Each module has a purpose, screens, rules and data needs.
- Every `Site*.dc.html` board is covered by exactly one module.
- Rules reference GST, licence gating, privacy and confirm steps where they apply.
- Open questions are listed and none is hidden inside a rule.
- Once approved, the Panel API spec section 5 (screen to resource map) is updated to these 8 modules.
