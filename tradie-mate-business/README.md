# tradie-mate-business/ — TradieMate Business (website add-on + business panel)

Separate service, deployed separately, with its **own DB**. Shares login (Better Auth),
entitlement and payments (Stripe) with the core via `packages/*`.

Architecture decision: [`docs/decisions/2026-11-28-business-website-service-architecture.md`](../docs/decisions/2026-11-28-business-website-service-architecture.md) (APPROVED).
Spec: [`docs/specs/2026-11-28-business-website-and-panel.md`](../docs/specs/2026-11-28-business-website-and-panel.md).

## Directories

| Directory | Role | Stack | Status |
| --- | --- | --- | --- |
| `panel/` | Business panel + editor (UI only) | Next.js | Scaffold — needs a UI ADR before building screens |
| `api/`   | The business's own API | **framework not yet decided** — separate implementation ADR | Scaffold |
| `sites/` | Published sites, **statically built per site** | Astro | Scaffold |
| `worker/`| DNS/SSL (Cloudflare for SaaS), core webhooks, traffic aggregation, site rebuild | Node | Scaffold |
| `db/`    | Business DB schema + migrations | Drizzle | Scaffold |

## Boundaries (enforced via ESLint `no-restricted-imports`)

- `tradie-mate-business/*` must **not** import `tradie-mate-api`, and vice versa.
- Only import shared data from `packages/*`.
- `tradie-mate-business/*` has its **own** `DATABASE_URL` + R2 bucket, region AU. Does not connect to the core DB.

## Business panel sign-in

Deploy the verified [Step 2 Core resolver](../docs/decisions/2026-11-30-auth-step-2-session-profiles.md) before enabling the [Step 3 panel flow](../docs/decisions/2026-11-30-auth-step-3-business-panel-sign-in.md).

| Service | Browser auth configuration |
| --- | --- |
| Core API | Set `BETTER_AUTH_URL`, `WEB_APP_URL`, `BUSINESS_PANEL_URL` and the server-only `INTERNAL_SERVICE_TOKEN`. On HTTPS environments, set `AUTH_COOKIE_DOMAIN` to the first-party parent domain shared by Core, web, panel, and the Business API. |
| Official web | Set `CORE_AUTH_URL` to the Core URL ending in `/api/auth`, `WEB_APP_URL` to the official web origin, and `BUSINESS_PANEL_URL` to the panel origin. |
| Business API | Set `CORE_API_URL` to the Core API base, `PANEL_URL` to the panel origin, and `INTERNAL_SERVICE_TOKEN` to the Core service token. During rotation, set Core's `INTERNAL_SERVICE_TOKEN_NEXT` before switching the Business API to the new token. |
| Business panel | Set `CORE_AUTH_URL`, `NEXT_PUBLIC_WEB_URL`, `NEXT_PUBLIC_BUSINESS_API_URL` and `PANEL_URL` to their browser-accessible URLs. |

For local testing, use `localhost` consistently across Core (`3000`), official web (`3001`), Business API (`4100`), and panel (`4200`). Leave `AUTH_COOKIE_DOMAIN` unset so all ports use the same host-only cookie. Register the staging Core `/api/auth/callback/google` and `/api/auth/callback/apple` URLs with the respective sign-in providers. Published sites use their separate public domain and do not participate in panel sign-in.

## Decisions made (28/11/2026)

1. Site publishing: **statically built per site** (not SSR snapshot).
2. API: **there is a separate `tradie-mate-business/api`**, framework to be decided later in a separate ADR.
3. Session: business **calls the core session API** (does not verify JWT itself).
4. Custom hostname + SSL: **Cloudflare** (Cloudflare for SaaS).

> Phase 0 is scaffold only. Each app (`panel`, `api`, `sites`, `worker`, `db`) is
> built in a later phase, with each UI/architecture change having its own ADR per AGENTS.md.
