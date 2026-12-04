import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * ADR-0047 Slice 2: expense CRUD + owner-only tax report on earnings routes.
 * Disposable loopback DB only (role c1_test). Never Neon.
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0047 earnings expenses + tax-report', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>

  type Actor = {
    id: string
    orgId: string
    profileId: string
    auth: Record<string, string>
  }

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 4 })
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  async function owner(): Promise<Actor> {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `exp-${randomUUID()}@example.test`,
        password: 'LocalExpenseFixture123!',
        first_name: 'Ex', last_name: 'Pense', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode, result.body).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    await sql`update organisations set gst_registered = true where id = ${profile.org_id}`
    return {
      id: accountId as string,
      orgId: profile.org_id as string,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  async function withRole(orgOwner: Actor, role: 'manager' | 'tradie') {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `${role}-${randomUUID()}@example.test`,
        password: 'LocalExpenseFixture123!',
        first_name: role, last_name: 'Member', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode, result.body).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`
      insert into profiles (org_id, account_id, role, display_name, status)
      values (${orgOwner.orgId}, ${accountId}, ${role}, ${role}, 'active')
      returning id`
    // Switch active session profile to the shared org role.
    const switched = await api.inject({
      method: 'POST', url: '/auth/profile',
      headers: { authorization: `Bearer ${token}` },
      payload: { profileId: profile.id },
    })
    expect(switched.statusCode, switched.body).toBe(200)
    return {
      id: accountId as string,
      orgId: orgOwner.orgId,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  function createBody(overrides: Record<string, unknown> = {}) {
    return {
      supplier: 'Reece Plumbing',
      spentOn: '2026-03-15',
      amountCents: 1100,
      gstClaimable: true,
      ...overrides,
    }
  }

  it('creates, lists, soft-deletes expenses with Core GST and Idempotency-Key replay', async () => {
    const actor = await owner()
    const key = randomUUID()
    const created = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody(),
    })
    expect(created.statusCode, created.body).toBe(201)
    const expense = created.json().data.expense
    expect(expense).toMatchObject({
      supplier: 'Reece Plumbing',
      amountCents: 1100,
      gstCents: 100,
      spentOn: '2026-03-15',
    })
    expect(expense).not.toHaveProperty('deletedAt')

    const replay = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody(),
    })
    expect(replay.statusCode).toBe(201)
    expect(replay.headers['idempotency-replayed']).toBe('1')
    expect(replay.json().data.expense.id).toBe(expense.id)

    const conflict = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody({ amountCents: 2200 }),
    })
    expect(conflict.statusCode).toBe(409)
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT')

    const listed = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().data.expenses.map((e: { id: string }) => e.id)).toContain(expense.id)

    const deleted = await api.inject({
      method: 'DELETE', url: `/earnings/expenses/${expense.id}`, headers: actor.auth,
    })
    expect(deleted.statusCode).toBe(200)
    expect(deleted.json().data.deletedAt).toBeTruthy()

    const after = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    expect(after.json().data.expenses.map((e: { id: string }) => e.id)).not.toContain(expense.id)

    const [row] = await sql`select deleted_at is not null as soft from expenses where id = ${expense.id}`
    expect(row.soft).toBe(true)

    const [audit] = await sql`
      select action, changes from audit_log
      where org_id = ${actor.orgId} and entity = 'expense' and entity_id = ${expense.id} and action = 'expense.delete'
      order by at desc limit 1`
    expect(audit?.action).toBe('expense.delete')
    expect(audit?.changes).toMatchObject({ before: { id: expense.id, gstCents: 100 } })
  })

  it('isolates two orgs and ignores client gstCents', async () => {
    const a = await owner()
    const b = await owner()
    const created = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...createBody(), gstCents: 9999 },
    })
    // .strict() rejects unknown gstCents
    expect(created.statusCode).toBe(422)

    const ok = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ gstClaimable: false, amountCents: 5500 }),
    })
    expect(ok.statusCode).toBe(201)
    expect(ok.json().data.expense.gstCents).toBe(0)

    const bList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: b.auth })
    expect(bList.json().data.expenses).toEqual([])
  })

  it('allows manager create/list and forbids tradie write + manager/tradie tax-report', async () => {
    const boss = await owner()
    const manager = await withRole(boss, 'manager')
    const tradie = await withRole(boss, 'tradie')

    const managerCreate = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...manager.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ supplier: 'Bunnings' }),
    })
    expect(managerCreate.statusCode, managerCreate.body).toBe(201)

    const managerList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: manager.auth })
    expect(managerList.statusCode).toBe(200)
    expect(managerList.json().data.expenses.length).toBeGreaterThan(0)

    const tradieCreate = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...tradie.auth, 'idempotency-key': randomUUID() },
      payload: createBody(),
    })
    expect(tradieCreate.statusCode).toBe(403)

    const tradieList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: tradie.auth })
    expect(tradieList.statusCode).toBe(403)

    const managerTax = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: manager.auth })
    expect(managerTax.statusCode).toBe(403)
    expect(managerTax.json().error.code).toBe('FORBIDDEN')

    const tradieTax = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: tradie.auth })
    expect(tradieTax.statusCode).toBe(403)

    const ownerTax = await api.inject({ method: 'GET', url: '/earnings/tax-report?period=quarter', headers: boss.auth })
    expect(ownerTax.statusCode, ownerTax.body).toBe(200)
    const report = ownerTax.json().data
    expect(report.bas).toMatchObject({
      gstOnExpensesCents: expect.any(Number),
      basGstToPayCents: expect.any(Number),
    })
    expect(report.exclusions).toEqual(expect.arrayContaining([
      'Deleted expenses are excluded',
      'GST is counted on a cash basis, from paid invoices',
    ]))
  })

  it('excludes soft-deleted expenses from BAS gstOnExpensesCents', async () => {
    const actor = await owner()
    const [tzRow] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${actor.orgId}`
    const tz = tzRow.tz as string
    const [days] = await sql`select to_char((now() at time zone ${tz})::date, 'YYYY-MM-DD') as today`
    const spentOn = days.today as string

    const live = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ spentOn, amountCents: 1100, gstClaimable: true }),
    })
    expect(live.statusCode).toBe(201)
    const liveId = live.json().data.expense.id as string

    const doomed = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ spentOn, amountCents: 2200, gstClaimable: true, supplier: 'Doomed' }),
    })
    expect(doomed.statusCode).toBe(201)
    const doomedId = doomed.json().data.expense.id as string
    expect(doomed.json().data.expense.gstCents).toBe(200)

    await api.inject({ method: 'DELETE', url: `/earnings/expenses/${doomedId}`, headers: actor.auth })

    const report = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: actor.auth })
    expect(report.statusCode).toBe(200)
    expect(report.json().data.bas.gstOnExpensesCents).toBe(100)

    // live row still listed
    const list = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    const ids = list.json().data.expenses.map((e: { id: string }) => e.id)
    expect(ids).toContain(liveId)
    expect(ids).not.toContain(doomedId)
  })
})
