# tradie-mate-business/ — TradieMate Business (website add-on + business panel)

The Business Panel serves its UI, Business HTTP endpoints and published site requests on one listener. Business uses its own database and shares sign-in, entitlements and payments with Core through the existing API contracts.

Architecture decisions: [Business responsibilities](../docs/decisions/2026-11-28-business-website-service-architecture.md) and [Panel HTTP consolidation](../docs/decisions/2026-12-11-cloudflare-web-and-core-vps.md).
Spec: [`docs/specs/2026-11-28-business-website-and-panel.md`](../docs/specs/2026-11-28-business-website-and-panel.md).

## Directories

| Directory | Role | Stack |
| --- | --- | --- |
| `panel/` | Business Panel, editor, Business API and storefront HTTP | Next.js, Fastify |
| `sites/` | Static builds of published sites | Astro |
| `worker/` | Business background jobs, event processing and site builds | Node, BullMQ |
| `db/` | Business database schema and migrations | Drizzle |

## Boundaries (enforced via ESLint `no-restricted-imports`)

- `tradie-mate-business/*` must **not** import `tradie-mate-api`, and vice versa.
- Only import shared data from `packages/*`.
- Business uses `BUSINESS_DATABASE_URL` and its own R2 bucket. It accesses Core data through the Core API.

## Business panel sign-in

Deploy the verified [Step 2 Core resolver](../docs/decisions/2026-11-30-auth-step-2-session-profiles.md) before enabling the [Step 3 panel flow](../docs/decisions/2026-11-30-auth-step-3-business-panel-sign-in.md).

| Service | Browser auth configuration |
| --- | --- |
| Core API | The existing auth settings use `BETTER_AUTH_URL`, `WEB_APP_URL`, `BUSINESS_PANEL_URL` and the server-only `INTERNAL_SERVICE_TOKEN`. On HTTPS environments, `AUTH_COOKIE_DOMAIN` is the first-party parent domain shared by Core, web and Panel. |
| Official web | Set `CORE_AUTH_URL` to the Core URL ending in `/api/auth`, `WEB_APP_URL` to the official web origin, and `BUSINESS_PANEL_URL` to the panel origin. |
| Business Panel | Set `CORE_AUTH_URL`, `NEXT_PUBLIC_WEB_URL` and `PANEL_URL` to their browser-accessible URLs. The server also reads `CORE_API_URL`, `INTERNAL_SERVICE_TOKEN` and the other server variables in [the example environment](panel/.env.example). |

For local sign-in, use `localhost` across Core (`3000`), official web (`3001`) and Panel (`4200`). With `AUTH_COOKIE_DOMAIN` unset, these ports share the host-only cookie. Published sites use their separate public domains.

## HTTP paths

The Panel hostname serves the Next.js UI, `/v1` and `/docs`. Published hostnames serve site files and the existing `/public/enquiries` and `/public/track` endpoints. The shared listener also serves `/health` for process probes and the signed Core webhook at `POST /events/core`. See the [Panel README](panel/README.md) for the Node entry point and local environment migration.
