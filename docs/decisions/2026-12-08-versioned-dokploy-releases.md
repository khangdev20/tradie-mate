# ADR-0048: Version production releases on Dokploy

## Metadata

- **Date created:** 2026-12-08
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** GitHub Actions, the existing Docker build definitions, GitHub Container Registry, and six TradieMate applications in the Dokploy production environment.
- **Related spec:** N/A. This decision governs release infrastructure.
- **Related decisions:** [ADR-0009, Business deployment](2026-11-29-business-init.md), [ADR-0015, launch scope](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), and [ADR-0046, CI database safety](2026-12-05-ci-database-safety-guards.md).

## 1. Context & Problem to Solve

- The current `dev` head passed [GitHub Actions CI](https://github.com/khangdev20/tradie-mate/actions/runs/47978727208), including API, web, mobile, migration checks, and disposable database integration tests. The two `codex/dokploy-*` branches are older release preparations. Their Dockerfiles build the six running or configured applications, and their deployment history provides no versioned link to a passing CI run.
- Dokploy reads two different Git branches. The repository has zero webhooks and GitHub Actions has no deployment job. The team needs one production release version that identifies a single reviewed Git revision and the exact images promoted to Hostinger.
- ADR-0009 specifies `main` as the production deployment branch. GitHub `main` is currently 126 commits behind `dev`, so a reviewed promotion is needed to put the intended source and Dockerfiles on `main` before the first release.
- Neon Singapore already has a separate Core and Business database. The Core migration ledger on Singapore has a different hash for `0013` and one additional journal entry compared with `dev`. Core migrations `0015` and `0016` are pending by timestamp. The Business ledger matches `dev`. These facts came from a read-only metadata check.
- The web and Business panel are available through the current HTTPS domains. Both APIs and their workers still require Redis and other production settings before their first live rollout can be verified.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Release from a Git tag and deploy by image digest

1. Promote the approved Dockerfiles into the reviewed release source. Keep the current pull request and push checks, including ADR-0046's isolated loopback fixtures. Apply the same required checks to the exact Git SHA selected by a production tag of the form `vX.Y.Z`. Require that SHA to be reachable from `main` before publishing. Protect the production tag pattern from moves or deletion where GitHub rules are available.
2. Build the images for `core-api`, `core-worker`, `business-api`, `business-worker`, `business-panel`, and `website` from that SHA. Give each image the release tag and record its digest in a GitHub Actions release artifact alongside the tag and SHA. Build the frontend images with the established `tradiemate.khangvo.dev` URLs. Supply service credentials through runtime configuration.
3. After all required checks and image builds pass, serialize rollout to the TradieMate production environment. Point the six existing Dokploy application records at the release digests and confirm completion for each app. Use the application health endpoints and worker container status to verify the result, and record the outcome against the release version. Use credentials stored in the GitHub production environment for deployment and a read-only registry pull identity in Dokploy. Use the existing GitHub and Dokploy accounts and verify available storage and pull allowances before enabling publishing.
4. Before the first backend rollout, reconcile the Singapore Core migration baseline with the approved migration history. Check the expected state of the invoice repair and expense schema on a disposable fixture that reproduces the observed history. Handle any production migration separately with the migration owner and an explicit rollout plan. Keep CI on disposable databases and keep owner credentials out of the deploy job.
5. Retain the last known good release manifest. To roll back, select its digests through the same serialized deployment path after checking schema compatibility. If an app fails, record the per-app deployment state and stop subsequent rollout steps. Verify a rehearsal with a failed health check and a compatible rollback before authorizing automatic production promotion.

**Benefits.** A release is traceable from a single version to the tested commit, all six image digests, and observed service health. Rollback reuses previously built images.

**Trade-offs.** This adds registry authentication and storage. The first rollout depends on current service configuration, and a six-service rollout can briefly contain mixed revisions. Verify API and database compatibility during the release window.

### Option B — Let Dokploy rebuild from a Git webhook

This keeps Docker builds on Hostinger and is simpler to connect. A push-triggered webhook can race GitHub Actions, and rebuilding on rollback depends on the current build environment and base images. The release manifest in Option A provides a verifiable record of the artifacts shipped.

## 3. Pre-Decision Human Accessibility & UX Audit

N/A — Backend/Infra only. The decision changes how existing applications are built and promoted. Existing pages and interaction flows are outside the scope. Deploy verification will include the public website and the Business panel sign-in redirect at their established URLs.

## 4. Verification Plan

- [ ] Confirm a release tag on a `main` commit runs the required checks for that SHA. Confirm a tag outside `main` or a failing check blocks publishing and deployment.
- [ ] Confirm one release tag maps to six successfully built image digests and one Git SHA.
- [x] Reproduce the observed Singapore migration history in a disposable Core database and compare the schema after applying current migrations against a fresh database. The schema dumps matched, with the upgraded database retaining its legacy ledger entry.
- [ ] Verify service prerequisites and apply the reviewed database migration before the first production rollout.
- [ ] Compare the six images requested by Dokploy with the release artifact. Check both API health routes, both worker startups, the public website, and the panel redirect.
- [ ] Rehearse a failed rollout and verify recovery to the previous compatible release without changing production database history.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** `khangdev20`
- **Date approved:** 2026-12-08
- **Notes / Attached conditions:** Approved in chat to proceed with version tags and to use the Dokploy UI for server-side configuration.

## 6. Operating the release workflow

1. Configure the GitHub `production` environment variables `DOKPLOY_URL` (HTTPS origin), `DOKPLOY_APPLICATION_IDS` (JSON map keyed by the six application names above), and `GHCR_PULL_USER`. Set the environment secrets `DOKPLOY_API_TOKEN` and `GHCR_PULL_TOKEN`. Keep application runtime variables in Dokploy. The website build accepts a public `NEXT_PUBLIC_MAPBOX_TOKEN` as a GitHub repository variable.
2. Disable application Auto Deploy in Dokploy before enabling production releases. Once the database baseline and runtime are ready, rehearse the rollout and recovery on disposable services before setting the repository variable `DOKPLOY_RELEASE_ENABLED` to `true`.
3. When CI passes on a reviewed commit on `main`, create and push a new `vX.Y.Z` tag on that commit. Wait for the release workflow to finish before tagging the next version. Check the GitHub release's `release.json` and the rollout job for the exact image difests and verification outcome.
4. For a retry or a compatible rollback, run **Versioned Dokploy release** manually from `main` with the published version. After a failure, check GitHub Actions and Dokploy to identify which applications moved and confirm the database schema is compatible with the selected version before retrying.
