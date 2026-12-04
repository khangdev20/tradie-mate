import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const fixtureUrl = process.env.C1_TEST_DATABASE_URL
const migrationSql = readFileSync(
  join(__dirname, '../../drizzle/0015_phase2_invoice_counters_cleanup.sql'),
  'utf8',
).replaceAll('--> statement-breakpoint', '')

async function nextInvoiceNumber(sql: ReturnType<typeof postgres>, orgId: string) {
  const [row] = await sql`
    insert into invoice_sequence (org_id, counter) values (${orgId}, 1)
    on conflict (org_id) do update set counter = invoice_sequence.counter + 1
    returning counter
  `
  return row.counter as number
}

describe.skipIf(!fixtureUrl)('ADR-0046 migration 0015 invoice counters cleanup', () => {
  let sql: ReturnType<typeof postgres>
  let app: FastifyInstance
  const fixtureAccountIds: string[] = []
  const fixtureEmails: string[] = []
  const fixtureOrgIds: string[] = []

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 1 })
    const { buildApp } = await import('../../src/app')
    const { EntitlementService } = await import('../../src/services/entitlement.service')
    vi.spyOn(EntitlementService, 'requireEntitlement').mockResolvedValue(undefined)
    app = await buildApp()
  })

  afterAll(async () => {
    await sql?.unsafe('DROP TABLE IF EXISTS phase2_invoice_counters')
    if (sql && (fixtureAccountIds.length || fixtureEmails.length)) {
      const ids = fixtureAccountIds
      const emails = fixtureEmails
      await sql`delete from invoice_sequence where org_id in ${sql(fixtureOrgIds)}`
      await sql`delete from profiles where account_id = any(${ids})`
      await sql`delete from organisations where owner_id = any(${ids})`
      await sql`delete from "session" where user_id in (select auth_user_id::text from tradies where id = any(${ids}))`
      await sql`delete from account where user_id in (select auth_user_id::text from tradies where id = any(${ids}))`
      await sql`delete from "user" where email = any(${emails})`
      await sql`delete from tradies where id = any(${ids}) or email = any(${emails})`
    }
    vi.restoreAllMocks()
    await app?.close()
    await sql?.end()
  })

  async function seedOrg(label: string) {
    const email = `${label}-${randomUUID()}@example.test`
    fixtureEmails.push(email)
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email,
        password: 'LocalFixturePassword!',
        first_name: 'Mig',
        last_name: label,
        trade_type: 'OTHER',
      },
    })
    expect(response.statusCode, response.body).toBe(201)
    const tradieId = response.json().data.tradie_id as string
    fixtureAccountIds.push(tradieId)
    const [profile] = await sql`select org_id from profiles where account_id = ${tradieId} limit 1`
    fixtureOrgIds.push(profile.org_id as string)
    return profile.org_id as string
  }

  it('drops leftover phase2_invoice_counters and is safe to re-run', async () => {
    await sql.unsafe(`
      DROP TABLE IF EXISTS phase2_invoice_counters;
      CREATE TABLE phase2_invoice_counters (
        org_id uuid,
        counter integer NOT NULL
      );
    `)
    await sql.unsafe(migrationSql)
    expect((await sql`select to_regclass('public.phase2_invoice_counters') is not null as present`)[0].present).toBe(false)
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

  it('does not reuse or skip invoice numbers when leftover staging rows exist', async () => {
    const advanced = await seedOrg('advanced')
    const unfinished = await seedOrg('unfinished')
    const staleLower = await seedOrg('stale-lower')

    await sql`insert into invoice_sequence (org_id, counter) values (${advanced}, 10)
      on conflict (org_id) do update set counter = 10`
    await sql`delete from invoice_sequence where org_id = ${unfinished}`
    await sql`insert into invoice_sequence (org_id, counter) values (${staleLower}, 6)
      on conflict (org_id) do update set counter = 6`

    await sql.unsafe(`
      DROP TABLE IF EXISTS phase2_invoice_counters;
      CREATE TABLE phase2_invoice_counters (
        org_id uuid NOT NULL,
        counter integer NOT NULL
      );
    `)
    await sql`
      insert into phase2_invoice_counters (org_id, counter) values
        (${advanced}, 4),
        (${unfinished}, 7),
        (${staleLower}, 3)
    `

    await sql.unsafe(migrationSql)

    expect((await sql`select to_regclass('public.phase2_invoice_counters') is not null as present`)[0].present).toBe(false)
    expect((await sql`select counter from invoice_sequence where org_id = ${advanced}`)[0].counter).toBe(10)
    expect((await sql`select counter from invoice_sequence where org_id = ${unfinished}`)[0].counter).toBe(7)
    expect((await sql`select counter from invoice_sequence where org_id = ${staleLower}`)[0].counter).toBe(6)

    expect(await nextInvoiceNumber(sql, advanced)).toBe(11)
    expect(await nextInvoiceNumber(sql, unfinished)).toBe(8)
    expect(await nextInvoiceNumber(sql, staleLower)).toBe(7)

    expect(await nextInvoiceNumber(sql, advanced)).toBe(12)
    expect(await nextInvoiceNumber(sql, unfinished)).toBe(9)
    expect(await nextInvoiceNumber(sql, staleLower)).toBe(8)
  })
})
