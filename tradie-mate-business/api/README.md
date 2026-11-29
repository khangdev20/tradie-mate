# tradie-mate-business/api — The business's own API

Framework **not yet decided** (Fastify like the core, or something else) — to be decided in a separate
implementation ADR when building starts.

Responsibilities:
- Serve the panel: enquiries, site JSON/versions, custom domain, traffic roll-ups.
- Read from the core via the `@tradiemate/contracts` core client (jobs, customers, invoices, entitlements).
- Check sessions via the core session API, wrapped in `@tradiemate/auth`.
- Every query is scoped by `org_id`.

> Not yet built. Scaffold in phase 0.
