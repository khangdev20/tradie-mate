# tradie-mate-business/worker — Business background jobs

Responsibilities:
- Receive HMAC-signed webhooks from the core (`@tradiemate/contracts` events + signing), upsert
  `entitlements_cache` only when `version` is greater (idempotent).
- Check DNS + SSL certificates via **Cloudflare for SaaS** custom hostnames.
- Aggregate traffic events into daily totals.
- **Rebuild the site** on a `document.checked` / `document.expired` event (remove/add a badge
  within at most 15 minutes).
- Reconcile entitlements with the core every night.

> Not yet built. Scaffold in phase 0.
