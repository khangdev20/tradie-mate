import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const fixtureUrl = process.env.C1_TEST_DATABASE_URL
const migrationSql = readFileSync(
  join(__dirname, '../../drizzle/0015_phase2_invoice_counters_cleanup.sql'),
  'utf8',
).replaceAll('--> statement-breakpoint', '')

describe.skipIf(!fixtureUrl)('ADR-0046 migration 0015 invoice counters cleanup', () => {
  let sql: ReturnType<typeof postgres>

  beforeAll(() => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 1 })
  })

  afterAll(async () => {
    await sql?.end()
  })

  it('drops leftover phase2_invoice_counters and is safe to re-run', async () => {
    await sql.unsafe(`
      DROP TABLE IF EXISTS phase2_invoice_counters;
      CREATE TABLE phase2_invoice_counters (
        org_id uuid,
        counter integer NOT NULL
      );
    `)
    // Empty leftover must not fail; table must be removed.
    await sql.unsafe(migrationSql)
    expect((await sql`select to_regclass('public.phase2_invoice_counters') is not null as present`)[0].present).toBe(false)

    await sql.unsafe(`
      CREATE TABLE phase2_invoice_counters AS
      SELECT org_id, counter FROM invoice_sequence;
    `)
    const staged = await sql`select count(*)::int as n from phase2_invoice_counters`
    await sql.unsafe(migrationSql)
    expect((await sql`select to_regclass('public.phase2_invoice_counters') is not null as present`)[0].present).toBe(false)
    expect((await sql`select count(*)::int as n from invoice_sequence`)[0].n).toBeGreaterThanOrEqual(staged[0].n)

    await sql.unsafe(migrationSql)
    expect((await sql`select to_regclass('public.phase2_invoice_counters') is not null as present`)[0].present).toBe(false)

    const [owner] = await sql`
      select r.rolname as owner
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      join pg_roles r on r.oid = p.proowner
      where n.nspname = 'app_private' and p.proname = 'resolve_api_key'
    `
    expect(owner?.owner).toBe('tm_core_lookup')
  })
})
