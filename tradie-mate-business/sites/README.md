# tradie-mate-business/sites — Published sites (Astro, statically built per site)

Served at `<slug>.<site domain>` and custom domains. The domain is registered
**separately** from the app (to isolate cookies/scripts).

Decision: **statically built per site** (not SSR reading a snapshot from R2).

Freshness rules (spec): data that may change for legal/trust reasons (documents, reviews,
availability) is refreshed via webhooks from the core, cached for at most **15 minutes**. When a badge
expires, the worker **rebuilds** the site to remove the badge within 15 minutes.

Render sections with `@tradiemate/site-sections` (no client JS) + `@tradiemate/site-schema`.

> Not yet built. Scaffold in phase 0.
