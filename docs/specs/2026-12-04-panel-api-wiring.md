# Business Panel: wiring the UI to the Business API

Status: DRAFT (needs an ADR and human approval before code)
Date: 2026-12-04
Scope: `tradie-mate-business/panel` only. Replace sample data (`src/app/dashboard/_data/*.ts`) with calls to the Business API for the screens whose routes exist. No API changes.
Builds on: `docs/specs/2026-12-02-business-panel-modules.md` (what each module shows), `docs/specs/2026-12-02-business-panel-api.md` (routes), `docs/specs/2026-12-02-panel-api-completion-and-core-wiring.md`, ADR-0035, ADR-0036, ADR-0037
Governed by: ADR-0015 (scope freeze), ADR-0017

## 1. Purpose

The Business API now serves 51 routes. The Panel calls only `/v1/me` and the sites list, create and publish routes. Every other screen reads from `_data/*.ts`. This spec defines how to connect the screens that have a route, keep the rest as clearly labelled samples, and do it without changing how the Panel looks.

## 2. Principles

1. **No visual change.** Layouts, tokens and components from the OS-style boards stay. Only the data source changes. Where the API shape differs from the sample shape, an adapter converts it, not the component.
2. **Wire only what exists.** A screen is wired if every field it shows has an API source. Otherwise it stays on sample data and says so.
3. **No fake success.** A button never reports success unless the API did. Sample actions stay disabled or clearly sample.
4. **Client-side fetching.** The session is a cross-origin cookie (`NEXT_PUBLIC_BUSINESS_API_URL`, `credentials: 'include'`). Server components cannot forward it, so data screens fetch on the client with React Query, which the Panel already uses.
5. **One schema.** Parse every response with the zod schemas in `@tradiemate/contracts`. A schema change then breaks the Panel type-check, not production.
6. **Smallest change set.** One resource at a time, each in its own batch that type-checks, lints and builds.

## 3. Architecture

```
src/lib/
  api.ts                  request(), PanelApiError, session events (exists; extend, do not replace)
  api/                    one file per resource: enquiries.ts, traffic.ts, domains.ts, sites.ts,
                          assets.ts, customers.ts, payments.ts, reports.ts, quotes.ts, reviews.ts,
                          schedule.ts, overview.ts
  queries/                React Query hooks and query keys, one file per resource
  adapters/               API model -> the shape the existing component already takes
  format.ts               money (integer cents -> AUD), dates in the business timezone, relative time
src/app/dashboard/
  <screen>/               page.tsx and the existing component; swap the _data import for a hook
  _data/                  files stay until the last screen using them is wired, then are deleted
```

Rules:
- `request()` keeps `credentials: 'include'`, 12 second timeout, `X-Expected-Profile-Id` on writes, and the session-change events. Add: response parse with a schema, `Idempotency-Key` on writes that need one, `If-Match` on draft saves, and a typed error with `code` and `details`.
- Add `@tradiemate/contracts` to the Panel's dependencies (a workspace package, not a new one). Import schemas and types only. Do not import server code.
- Query keys include the org and profile id so switching profile never shows another business's data. Clear the cache on profile change and on sign-out (the existing session gate already signals both).
- Defaults: `staleTime` 30 seconds (exists). Lists use `useInfiniteQuery` with the cursor from the API. Mutations invalidate the matching keys.
- Money arrives as integer cents. Format only in `format.ts`. GST amounts come from the API and are never recalculated in the Panel.
- Dates arrive in UTC. Show them in the business timezone.

## 4. Screen map

Wave 1 uses routes built under ADR-0035 and has no core dependency except accept and reply. Waves 2 and 3 use the Facade routes from ADR-0037.

### Wave 1: Native routes

| Screen | Route in Panel | API | Notes |
|---|---|---|---|
| Enquiries | `/dashboard/enquiries` | `GET /v1/enquiries` (filters, cursor), `GET /v1/enquiries/:id`, `POST .../reply`, `.../accept`, `.../quote`, `.../close` | Status labels map `new/replied/quoted/booked/closed/spam` to the board chips (New, Replied, Quoted, Booked). Reply and accept need a confirm step. Accept sends `Idempotency-Key`. Needs the `website` plan, so handle the plan-missing error with an upsell state |
| Traffic | `/dashboard/traffic` | `GET /v1/traffic?range=`, `GET /v1/traffic/breakdown?by=` | Range toggle drives the query. Compare when the API returns it |
| Domain | `/dashboard/domain` | `GET/POST /v1/sites/:id/domains`, `.../verify`, `.../primary`, `DELETE` | Owner only. Show DNS records from the API. Verify is rate limited, so disable the button while pending and show the retry time. Note that DNS verification is not final yet (see section 9) |
| Editor | `/edit-site` | `GET /v1/sites/:id`, `PUT .../draft` (`If-Match`), `PUT .../template`, `POST .../publish`, `GET .../versions`, `POST .../rollback`, assets routes | On 409 show "This draft changed in another tab" with a reload action. Never overwrite silently. Asset upload: create, upload to the signed URL, then complete |
| Templates and store | `/dashboard/templates*` | `GET /v1/templates`, `PUT .../template`, `POST /v1/templates/:id/checkout` | Owner only for checkout. Redirect to the returned URL. Entitlement arrives later, so refetch on return |
| Published and sites list | `/dashboard/published`, `/sites` | `GET /v1/sites`, `GET .../versions` | Show build status (queued, building, succeeded, failed) with polling while a build runs (every 5 seconds, stop on a final state) |

### Wave 2: Facade reads

| Screen | API | Notes |
|---|---|---|
| Home (Overview) | `GET /v1/overview` | One call fills the four money tiles, today's jobs, website card |
| Customers | `GET /v1/customers`, `GET /v1/customers/:id` | Search and source filter go to the API when it supports them, else filter the loaded page only and say so |
| Payments | `GET /v1/payments/summary`, `GET /v1/payments/invoices` | Owner only. Payouts list stays sample until a route exists |
| Reports | `GET /v1/reports?period=` | Owner only. BAS block shows the API figures with "guide only" |

### Wave 3: Facade reads and writes

| Screen | API | Notes |
|---|---|---|
| Quotes | `GET /v1/quotes`, `GET /v1/quotes/summary`, `POST /v1/quotes/nudge` | Nudge shows the count and recipients preview, then confirms. `Idempotency-Key` required |
| Reviews | `GET /v1/reviews`, `GET /v1/reviews/summary`, `PUT /v1/reviews/:id/reply` | Public reply shows a preview before posting |
| Schedule | `GET /v1/schedule?from=&to=`, `PUT /v1/jobs/:id/assignment` | Drag to reassign. On a document-block conflict show the reason from `details` and do not move the card |
| Customer notes, invoice remind | `PUT /v1/customers/:id/notes`, `POST /v1/payments/invoices/:id/remind` | Remind is a text to a customer, so it needs a confirm step and handles the rate-limit error |

### Not wired (stay on sample data)

Insights (all four tabs), Digest, Team, Integrations, Settings, Plan, Customer texts (SMS templates), Track. These have no approved route (ADR-0015, ADR-0037). Each must show a visible "Sample data" label or keep the existing `SampleAction` pattern, so nobody mistakes them for real figures.

## 5. States every wired screen must have

| State | Behaviour |
|---|---|
| Loading | Skeleton rows or tiles in the final layout, `aria-busy` on the region. No layout jump. Reduced motion: no shimmer |
| Empty | Plain message and the next action (for example "No enquiries yet. Publish your site to start receiving them") |
| Error | What failed, in plain words, and a Retry button. Use the API `error` text only when it is safe to show. Never show raw codes or stack traces |
| Forbidden role | Owner-only screens show "Only the owner can see this" for a manager. Do not render data |
| Plan missing | Upsell state for `website` or `insights` with a link to Plan. No data call retry loop |
| Session ended | The existing session gate handles 401 and profile change. Do not duplicate it |
| Offline or timeout | Banner with Retry. Keep the last data on screen, marked as out of date |
| Pending write | Button shows progress and is disabled. Result announced in a live region |

## 6. Mutations

- Customer-visible actions (reply text, accept, nudge, remind, review reply, publish, domain changes, checkout) need a confirm step that names the effect and the recipient or count.
- Generate one `Idempotency-Key` per user intent (`crypto.randomUUID()`), reuse it on a retry of the same intent, and create a new one for a new intent.
- No optimistic updates for anything that sends a message or moves money. Optimistic updates are allowed for status changes that are easy to undo (for example closing an enquiry), with rollback on error.
- After success, invalidate the list and detail keys, and move focus to the changed item or a confirmation message.
- Errors from writes show inline near the control, not only as a toast.

## 7. Security and privacy

- Cookies stay `HttpOnly` (set by the auth service). The Panel never reads or stores tokens.
- Cross-origin writes rely on the API's CORS allowlist for the Panel origin and on `X-Expected-Profile-Id`. Verify the API rejects writes from other origins. Report any gap, do not patch the API here.
- Do not put personal data (names, phones, emails) in URLs, query keys that are logged, `console.*`, analytics or error reports. Use ids in URLs.
- Do not persist API data in `localStorage` or `sessionStorage`.
- Customer phone numbers are shown only where the board shows them. Do not add a call or copy action that is not on the board.
- Public site and `/public/*` routes are not part of the Panel.

## 8. Accessibility (WCAG AA)

- Every async region has a loading and an error state announced to screen readers (`aria-busy`, `role="status"` for results, `role="alert"` for failures).
- Filter chips, tabs and toggles keep their current roles and become controlled by query state. The selected state is announced.
- After a mutation, focus moves to a stable element (the updated row, or the confirmation). Never lose focus to the document body.
- Confirm dialogs trap focus, close on Escape, and return focus to the trigger.
- Lists with cursor pagination use a "Load more" button, not infinite scroll without a way to stop. The button states how many are loaded.
- Do not rely on colour for status. The existing `StatusDot` with text stays.
- Touch targets stay at 44px or larger on narrow widths, and motion respects `prefers-reduced-motion`.

## 9. Known limits of the API today (do not hide them in the UI)

- Domain verification records a check and sets a status, but does not perform the real DNS check yet. The Domain screen must show the status the API returns and must not claim a domain is live unless the API says so.
- Enquiry accept and reply depend on core routes. Until core is reachable, they return a core-unavailable error. Show it as "Couldn't reach TradieMate. Try again."
- Enquiry quote only changes the status until the core hand-off is wired.
- There is no reply history table. Show only `repliedAt`.
- Facade lists may be filtered only in part. Where the API does not support a filter, say so in the UI instead of filtering a partial page silently.

## 10. Testing and verification

The Panel has no test runner today. Add one as a dev tool (`vitest`, `@testing-library/react`, `jsdom`) in `tradie-mate-business/panel` only. Local dev tools do not need scope approval under ADR-0015 section 2.3, but list them in the ADR.

Per wired screen:
- Adapter unit tests: API model to component shape, including empty and edge values (zero, null, long text).
- Component test with a mocked API: loading, filled, empty, error, forbidden, plan-missing.
- Mutation test: confirm step, idempotency key reused on retry, error shown, focus moved.
- Contract check: a test parses a fixture with the `@tradiemate/contracts` schema, so a schema change fails the test.

Per batch:
- `npm run type-check`, `npm run lint`, `npm run build` in `tradie-mate-business/panel`.
- Run the Panel against the Business API locally (`npm run dev:business`) and walk each wired screen once, signed in as an owner and as a manager. State plainly if this could not be run.
- `grep` shows no import of a deleted `_data` file.
- No change to `packages/ui`, `tradie-mate-business/api` or `tradie-mate-api` (report the need instead).

## 11. Delivery plan

| Phase | Work | Output |
|---|---|---|
| 0 | ADR, human approval | Approved ADR |
| 1 | Foundation: contracts dependency, `request()` extension, `format.ts`, query helpers, test runner, shared state components (skeleton, empty, error, forbidden, plan-missing) | No screen changes yet. Tests and build pass |
| 2 | Wave 1: Enquiries, Traffic, Domain, then Editor, Templates, Published | Native screens live |
| 3 | Wave 2: Overview, Customers, Payments, Reports | Facade reads live |
| 4 | Wave 3: Quotes, Reviews, Schedule and the writes | Facade writes live |
| 5 | Remove dead `_data` files, label what stays sample | Clean data layer |

Each phase ends with a report: screens wired, screens skipped and why, tests and build output.

## 12. Open questions

1. React Query only, or Next route handlers as a proxy? Recommendation: React Query direct to the Business API (the session cookie already works cross-origin).
2. Do we parse responses strictly in production, or only in development? Recommendation: strict everywhere. A failed parse shows the error state and reports the schema path, never the data.
3. Should the sample-data screens carry a visible label, or stay unchanged? Recommendation: add a small "Sample data" tag.
4. Is polling every 5 seconds acceptable for build status, or should the API offer an event stream later?
5. Do we add `msw` for API mocking, or keep simple `fetch` mocks? Recommendation: simple mocks first, to avoid another dependency.
6. When core is unreachable in local dev, should the Panel show accept and reply as disabled? Recommendation: leave them enabled and show the API error.

## 13. Acceptance

- ADR approved before code.
- Every screen in Wave 1 reads and writes through the API, with all states in section 5.
- Waves 2 and 3 follow in order, each reported separately.
- No sample data is shown as if it were real. Unwired screens carry a label.
- Responses are parsed with `@tradiemate/contracts` schemas.
- Type-check, lint, tests and build pass in the Panel. Only the Panel and its test setup changed.
- No personal data in URLs, logs or storage.
- Accessibility checks in section 8 pass for every wired screen.
