# ADR-0046: Close CI gaps for database safety (migrate, immutability, loopback, restricted fixtures)

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `.github/workflows/**`, `scripts/**`, root `package.json` scripts; Core drizzle `0013`/`0014` hash restore + forward `0015` (no product routes/UI)
- **Related spec:** [`docs/specs/2026-12-05-panel-api-gaps-v2.md`](../specs/2026-12-05-panel-api-gaps-v2.md) (verification: disposable loopback + `C1_TEST_DATABASE_URL` / `c1_test`)
- **Related decisions:** [ADR-0041](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md) (restricted runtime/worker roles), [ADR-0042](2026-12-05-panel-api-gaps-v2.md) (test DB loopback guard), [ADR-0011](2026-11-29-schema-alignment-fixes.md) (migration safety script), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)

---

## 1. Context & Problem to Solve

Today’s CI (`.github/workflows/ci.yml`) starts Postgres 16 and Redis for the Core API job, but it never runs `db:migrate`, never sets `C1_TEST_DATABASE_URL` / restricted-role URLs, and never runs Business API or worker tests. Integration suites that gate on those env vars (`describe.skipIf`) therefore pass CI while silently skipping — including panel money/links/deltas/aggregates, Core tenancy, and the outbox restricted-worker suite.

Local verification already proved the suites work on disposable loopback Postgres when fixtures exist (`c1_test`, `tm_core_api_fixture`, Business owner/runtime/worker fixtures). The login role `tm_core_worker_fixture` (required by `phase-2-outbox`) is still missing from the documented CI/setup path, so that suite stays skipped even when Core integration URLs are otherwise set.

Separate gaps:

1. **Committed migrations can be rewritten.** Drizzle journals record content hashes, but CI does not fail when an already-journaled `.sql` file is edited in place (which leaves databases that applied the old file on a different hash forever).
2. **Workflow / test config can point off-machine.** Runtime tests refuse non-loopback URLs under `NODE_ENV=test` (ADR-0042), but `.github/workflows` and vitest configs are not scanned, so a future edit could put a remote `DATABASE_URL` into CI YAML unnoticed.
3. **Skip inflation is invisible.** Vitest exit code 0 with `skipped > 0` is treated as green. There is no allowlist that fails the job when more than the known intentional skips appear.

Constraints: loopback-only disposable databases (never Neon / shared hosts); Core and Business stay separate databases; migrations use owner/direct URLs; runtime/worker tests use restricted logins that are members of `tm_core_*` / `tm_business_*` groups created by Phase 2 migrations; ADR-0015 — no product feature scope expansion.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): One CI DB-safety job + three scripts (migrate+fixtures+tests, migration immutability, URL scan)

- **Technical description:**

  #### A1. CI job `db-safety` (Postgres 16 + Redis 7 services)
  - Fresh databases on the service Postgres (e.g. `tm_core_ci`, `tm_biz_ci`), created by a setup script as a superuser/`postgres` role from the service.
  - Provision login roles after (or as part of) migrate:
    - Core owner/test: `c1_test` (LOGIN; used for `C1_TEST_DATABASE_URL`, `DATABASE_URL`, `DIRECT_DATABASE_URL`, `CORE_DISPATCH_TEST_DATABASE_URL`).
    - Core restricted: `tm_core_api_fixture` → `GRANT tm_core_runtime`; **`tm_core_worker_fixture` → `GRANT tm_core_worker`** (this closes the outbox skip).
    - Business owner: `tm_biz_owner` (or equivalent) for migrate + `BUSINESS_OWNER_TEST_DATABASE_URL` / `TEST_DATABASE_URL` / direct URL.
    - Business restricted: `tm_biz_runtime_fixture` → `tm_business_runtime`; `tm_biz_worker_fixture` → `tm_business_worker`.
  - Run `npm run db:migrate -w tradiemate-backend` (Core) and `npm run db:migrate -w @tradiemate/business-db` with direct owner URLs only.
  - Run Core tests with `AUTH_DEV_MOCK=0`, `C1_TEST_DATABASE_URL` / `DATABASE_URL` / `DIRECT_DATABASE_URL` = `postgres://c1_test@127.0.0.1:5432/tm_core_ci`, plus `CORE_RUNTIME_TEST_DATABASE_URL`, `CORE_DISPATCH_TEST_DATABASE_URL`, `CORE_WORKER_TEST_DATABASE_URL`, and loopback `REDIS_URL`.
  - Run Business API and worker tests with owner + restricted URLs and `BUSINESS_TEST_REDIS_URL=redis://127.0.0.1:6379`.
  - After each vitest run, parse the reporter summary and **fail if skipped count exceeds the known allowlist** (initially empty / zero once fixtures are present; any remaining intentional skip must be named in the script allowlist and justified in this ADR’s sign-off notes).

  #### A2. Migration immutability script (`scripts/check-migration-immutability.mjs`)
  - For each entry in `tradie-mate-api/drizzle/meta/_journal.json` and `tradie-mate-business/db/drizzle/meta/_journal.json`, resolve the committed `.sql` path.
  - Diff against the PR base (or `origin/dev` / `origin/main` as configured in the workflow): if the file existed on the base branch, its SHA-256 (or git blob hash) must be unchanged.
  - New journal entries / new files are allowed. Editing or replacing an existing migration fails CI. Complements (does not replace) `scripts/check-migration-safety.mjs` (destructive-SQL lint).

  #### A3. Non-loopback URL guard (`scripts/check-loopback-db-urls.mjs`)
  - Scan `.github/workflows/**`, vitest configs, and test setup files for `postgres(ql)?://` / `redis://` literals (and common env assignment patterns).
  - Fail if the host is not loopback (`localhost`, `127.0.0.1`, `[::1]`, `::1`). Reuse the host rules from `@tradiemate/contracts` `isLoopbackUrl` where practical.
  - Does not scan secrets stores or runtime `.env` (gitignored); this is config-as-code only.

  #### A4. Root `package.json` scripts
  - Wire `check:migrations` (existing), `check:migration-immutability`, `check:loopback-db-urls`, and a `ci:db-fixtures` / test-orchestrator script invoked by the workflow.
  - Keep the existing `api` / `mobile` / `web` jobs; either extend `api` carefully or add `db-safety` and make `auto-merge` depend on it. Prefer a dedicated job so unit-only failures stay separated from migrate+integration runtime.

- **Advantages:** Silent skips become CI failures; rewritten migrations are blocked; remote DB URLs cannot land in workflow/test config; `phase-2-outbox` finally runs under the restricted worker login ADR-0041 already requires.
- **Disadvantages / Trade-offs:** Longer CI wall time (migrate + full Core/Business suites). Fixture provisioning is CI/local-script responsibility, not a product migration. Allowlist must be updated deliberately if a new intentional `skipIf` appears.
- **Risks & mitigations:**

  | Risk | Mitigation |
  |---|---|
  | Fixture grants wrong / bypass RLS | Mirror local proven memberships; call existing `assertCoreRole` / `assertBusinessRole` inside suites |
  | Immutability false positive on first push of a new file | Compare only files that exist on the base ref |
  | Base ref missing in shallow clone | `actions/checkout` with `fetch-depth: 0` (or fetch base SHA) for the immutability job |
  | Host `localhost` vs `127.0.0.1` mismatch in suites that require `127.0.0.1` | CI URLs use `127.0.0.1` exclusively for integration env vars |
  | Business tests defaulting to `$USER@127.0.0.1` fail in CI | Always set `TEST_DATABASE_URL` / owner URL explicitly in the job |

### Option B (Alternative considered): Only document local fixture steps; leave CI as unit/type-check
- **Reason for not choosing it:** Does not close the silent-skip gap the requester named; panel and tenancy regressions can merge green.

### Option C (Alternative considered): Run migrations inside each test `beforeAll`
- **Reason for not choosing it:** Slow, races under vitest workers, and duplicates ownership of migrate that Drizzle journals already own. CI should migrate once per disposable DB.

---

## 3. Pre-Decision Human Accessibility & UX Audit

N/A — Backend/Infra only (CI workflows, shell/node scripts, package scripts). No user interface or interaction surfaces.

---

## 4. Verification Plan
- [x] Root scripts: `check:migrations`, `check:migration-immutability`, `check:loopback-db-urls` exit 0 on clean tree; immutability fails when a journaled `.sql` is mutated; loopback guard fails when a workflow URL host is non-loopback.
- [x] Local (empty env, disposable Postgres/Redis): provision fixtures including `tm_core_worker_fixture`; migrate Core + Business; run Core tests with `AUTH_DEV_MOCK=0` and all C1/runtime/dispatch/worker URLs; run Business API + worker tests; record pass/fail/**exact skipped list**.
- [x] Type-check for Core API, Business API, worker, and business-db. Scripts are plain JS.
- [x] Workflow validated structurally (no `act` / `actionlint` installed). `chore/**` push trigger added so this branch runs CI.
- [ ] First real GitHub Actions run: confirm job list, approximate runtime, skipped allowlist is empty (or matches ADR notes), and no suite named in the requester’s list is skipped.

### Local verification notes (2026-12-05)

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Core (incl. outbox self-cleanup + migration 0015) | 245 | 0 | 0 |
| Business API | 86 | 0 | 0 |
| Business worker | 13 | 0 | 0 |
| Upgrade path Core (55443, old 0013→0015) | 245 | 0 | 0 |
| Fresh path Core (56443) | 245 | 0 | 0 |

`phase-2-outbox` deletes all `outbox` rows before inserting its fixtures so `dispatchPending` cannot claim leftovers from other suites. Full Core vitest runs in one process.

**Neon baseline `[NEON-APPLIED]`:** keep `0013` at `cb2261e1…` (commit `3d8a823`) and `0014` at `a01e995d…` (commit `af2a1ed`). Current `0014` already matched Neon (no content change). In-place invoice-sequence edits from `4a6a8d9` move to forward migration `0015`. The `af2a1ed` schema `CREATE` grant is already in Neon’s `0014`; `0015` only ensures `resolve_api_key` ownership idempotently.

**One-time immutability transition** (recorded in `scripts/migration-immutability-transitions.json`): Core `0014` may change from `eb07d71c…` (`origin/dev`) to `a01e995d…` (Neon-applied). Reason: `applied hash on Neon; see ADR-0046`. No other migration gets an exception.

**0015 data safety:** leftover `phase2_invoice_counters` rows upsert into `invoice_sequence` with `GREATEST(existing, staged)` so counters never decrease; numbers already issued after a partial old-0013 cannot be reused, and unfinished staging still installs missing org counters.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`, Option A
- **Approver:** Khang Vo
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:** Approved in chat. Finish work may restore Neon-applied migration hashes (`0013` = `cb2261e1…`, `0014` = `a01e995d…`, case `[NEON-APPLIED]`), add forward migration `0015` for in-place-edit fixes, and keep CI path limits unless the approver expands them.

### Proposed known-skipped allowlist (initial)
- **Empty** once Option A fixtures and env vars are present. Any non-zero skip must be added here with file + test title + reason before the CI guard allows it.
