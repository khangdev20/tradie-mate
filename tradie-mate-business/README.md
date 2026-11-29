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

## Decisions made (28/11/2026)

1. Site publishing: **statically built per site** (not SSR snapshot).
2. API: **there is a separate `tradie-mate-business/api`**, framework to be decided later in a separate ADR.
3. Session: business **calls the core session API** (does not verify JWT itself).
4. Custom hostname + SSL: **Cloudflare** (Cloudflare for SaaS).

> Phase 0 is scaffold only. Each app (`panel`, `api`, `sites`, `worker`, `db`) is
> built in a later phase, with each UI/architecture change having its own ADR per AGENTS.md.
