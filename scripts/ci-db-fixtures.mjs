#!/usr/bin/env node
/**
 * ADR-0046: create disposable Core/Business databases and login roles for CI.
 *
 * Env:
 *   ADMIN_DATABASE_URL  — superuser/admin URL (default postgres://tradiemate:tradiemate@127.0.0.1:5432/postgres)
 *   CI_DB_PASSWORD      — password for fixture logins (default "ci"; empty string for passwordless/trust)
 *   CORE_DB_NAME        — default tm_core_ci
 *   BUSINESS_DB_NAME    — default tm_biz_ci
 *
 * Modes:
 *   (default)           create databases + login roles
 *   --grant-restricted  after migrate: grant runtime/worker group membership to fixture logins
 */
import { execFileSync } from 'node:child_process'

const adminUrl = process.env.ADMIN_DATABASE_URL ?? 'postgres://tradiemate:tradiemate@127.0.0.1:5432/postgres'
const password = process.env.CI_DB_PASSWORD ?? 'ci'
const coreDb = process.env.CORE_DB_NAME ?? 'tm_core_ci'
const businessDb = process.env.BUSINESS_DB_NAME ?? 'tm_biz_ci'
const grantOnly = process.argv.includes('--grant-restricted')

function quoteIdent(value) {
  return `"${String(value).replaceAll('"', '""')}"`
}

function quoteLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function withDatabase(url, database) {
  const parsed = new URL(url)
  parsed.pathname = `/${database}`
  return parsed.toString()
}

function psql(databaseUrl, sql) {
  execFileSync('psql', [databaseUrl, '-v', 'ON_ERROR_STOP=1', '-P', 'pager=off', '-c', sql], {
    stdio: 'inherit',
  })
}

function ensureLogin(role, { createRole = false } = {}) {
  const passwordSql = password === ''
    ? 'PASSWORD NULL'
    : `PASSWORD ${quoteLiteral(password)}`
  // Migrate owners must CREATEROLE: Core/Business migrations create NOLOGIN group roles.
  const createRoleSql = createRole ? 'CREATEROLE' : 'NOCREATEROLE'
  psql(adminUrl, `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ${quoteLiteral(role)}) THEN
    CREATE ROLE ${quoteIdent(role)} LOGIN ${passwordSql} NOSUPERUSER NOCREATEDB ${createRoleSql} INHERIT NOBYPASSRLS;
  ELSE
    ALTER ROLE ${quoteIdent(role)} WITH LOGIN ${passwordSql} NOSUPERUSER NOCREATEDB ${createRoleSql} INHERIT NOBYPASSRLS;
  END IF;
END
$$;
`)
}

function recreateDatabase(name, owner) {
  // DROP/CREATE DATABASE cannot run inside a multi-statement transaction (-c batches can).
  psql(adminUrl, `
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = ${quoteLiteral(name)} AND pid <> pg_backend_pid();
`)
  psql(adminUrl, `DROP DATABASE IF EXISTS ${quoteIdent(name)};`)
  psql(adminUrl, `CREATE DATABASE ${quoteIdent(name)} OWNER ${quoteIdent(owner)};`)
}

if (grantOnly) {
  psql(withDatabase(adminUrl, coreDb), `
GRANT CONNECT ON DATABASE ${quoteIdent(coreDb)} TO ${quoteIdent('tm_core_api_fixture')}, ${quoteIdent('tm_core_worker_fixture')};
`)
  psql(withDatabase(adminUrl, coreDb), `
GRANT USAGE ON SCHEMA public TO ${quoteIdent('tm_core_api_fixture')}, ${quoteIdent('tm_core_worker_fixture')};
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app_private') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA app_private TO tm_core_api_fixture, tm_core_worker_fixture';
  END IF;
END $$;
GRANT ${quoteIdent('tm_core_runtime')} TO ${quoteIdent('tm_core_api_fixture')};
GRANT ${quoteIdent('tm_core_worker')} TO ${quoteIdent('tm_core_worker_fixture')};
`)
  psql(withDatabase(adminUrl, businessDb), `
GRANT CONNECT ON DATABASE ${quoteIdent(businessDb)} TO ${quoteIdent('tm_biz_runtime_fixture')}, ${quoteIdent('tm_biz_worker_fixture')};
`)
  psql(withDatabase(adminUrl, businessDb), `
GRANT USAGE ON SCHEMA public TO ${quoteIdent('tm_biz_runtime_fixture')}, ${quoteIdent('tm_biz_worker_fixture')};
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app_private') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA app_private TO tm_biz_runtime_fixture, tm_biz_worker_fixture';
  END IF;
END $$;
GRANT ${quoteIdent('tm_business_runtime')} TO ${quoteIdent('tm_biz_runtime_fixture')};
GRANT ${quoteIdent('tm_business_worker')} TO ${quoteIdent('tm_biz_worker_fixture')};
`)
  console.log('Granted restricted fixture role memberships (including tm_core_worker_fixture).')
  process.exit(0)
}

ensureLogin('c1_test', { createRole: true })
ensureLogin('tm_biz_owner', { createRole: true })
for (const role of [
  'tm_core_api_fixture',
  'tm_core_worker_fixture',
  'tm_biz_runtime_fixture',
  'tm_biz_worker_fixture',
]) {
  ensureLogin(role)
}

recreateDatabase(coreDb, 'c1_test')
recreateDatabase(businessDb, 'tm_biz_owner')

psql(adminUrl, `GRANT CONNECT ON DATABASE ${quoteIdent(coreDb)} TO ${quoteIdent('c1_test')}, ${quoteIdent('tm_core_api_fixture')}, ${quoteIdent('tm_core_worker_fixture')};`)
psql(adminUrl, `GRANT CONNECT ON DATABASE ${quoteIdent(businessDb)} TO ${quoteIdent('tm_biz_owner')}, ${quoteIdent('tm_biz_runtime_fixture')}, ${quoteIdent('tm_biz_worker_fixture')};`)

console.log(`Created ${coreDb} (owner c1_test) and ${businessDb} (owner tm_biz_owner), including tm_core_worker_fixture.`)
