import type Stripe from 'stripe'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = process.env.C1_TEST_DATABASE_URL
const runtimeFixture = process.env.CORE_RUNTIME_TEST_DATABASE_URL

describe.skipIf(!fixture || !runtimeFixture)('ADR-0041 Core tenancy using a restricted login', () => {
  let owner: ReturnType<typeof postgres>
  let runtime: ReturnType<typeof postgres>
  let app: FastifyInstance
  let serviceHeaders: { authorization: string }
  let tenant: typeof import('@tradiemate/contracts/tenant-db')
  let billingAccount: string | undefined
  let runtimeDb: typeof import('../../src/config/db').db

  beforeAll(async () => {
    for (const [connection, user] of [[fixture!, 'c1_test'], [runtimeFixture!, 'tm_core_api_fixture']]) {
      const url = new URL(connection)
      if (url.hostname !== '127.0.0.1' || url.username !== user) throw new Error('Use disposable loopback fixtures.')
    }
    owner = postgres(fixture!)
    runtime = postgres(runtimeFixture!, { max: 1, prepare: false })
    vi.resetModules()
    vi.stubEnv('DATABASE_URL', runtimeFixture!)
    const { buildApp } = await import('../../src/app')
    const { env } = await import('../../src/config/env')
    const database = await import('../../src/config/db')
    runtimeDb = database.db
    tenant = await import('@tradiemate/contracts/tenant-db')
    await database.assertCoreRole('tm_core_runtime')
    const { EntitlementService } = await import('../../src/services/entitlement.service')
    vi.spyOn(EntitlementService, 'requireEntitlement').mockResolvedValue(undefined)
    const resolveEntitlements = EntitlementService.getEffectiveEntitlements.bind(EntitlementService)
    vi.spyOn(EntitlementService, 'getEffectiveEntitlements').mockImplementation(async (accountId, executor) => {
      if (accountId === billingAccount) return resolveEntitlements(accountId, executor)
      return {
        entitlements: { teamMembersLimit: 10, maxInvoicesPerMonth: 100 },
        currentPeriodStart: new Date('2026-12-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-31T23:59:59.999Z'),
      } as Awaited<ReturnType<typeof EntitlementService.getEffectiveEntitlements>>
    })
    serviceHeaders = { authorization: `Bearer ${env.INTERNAL_SERVICE_TOKEN}` }
    app = await buildApp()
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await app?.close()
    await owner?.end()
    await runtime?.end()
  })

  async function account() {
    const registered = await app.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `${randomUUID()}@example.test`, password: 'FixturePassword123!',
        first_name: 'Tenant', last_name: 'Fixture', trade_type: 'OTHER' },
    })
    expect(registered.statusCode, registered.body).toBe(201)
    const { tradie_id: id, access_token: token } = registered.json().data
    await owner`update tradies set is_onboarded = true where id = ${id}`
    const [profile] = await owner`select id, org_id from profiles where account_id = ${id}`
    return { id: id as string, orgId: profile.org_id as string, profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` } }
  }

  async function work(orgId: string, accountId: string, title: string) {
    const [customer] = await owner`insert into customers (org_id, tradie_id, name, phone)
      values (${orgId}, ${accountId}, ${title}, '0400111222') returning id`
    const [job] = await owner`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${orgId}, ${accountId}, ${customer.id}, ${title}, '1 Test St') returning id`
    return { customerId: customer.id as string, jobId: job.id as string }
  }

  it('restricts unfiltered reads, updates and deletes and clears pooled context on commit and rollback', async () => {
    const a = await account()
    const [b] = await owner`insert into organisations (name, kind, owner_id)
      values ('Second workspace', 'business', ${a.id}) returning id`
    await work(a.orgId, a.id, 'Tenant A')
    await work(b.id, a.id, 'Tenant B')
    expect(await runtime`select id from jobs`).toEqual([])
    await runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      expect(await tx`select title from jobs`).toEqual([{ title: 'Tenant A' }])
      expect(await tx`update jobs set title = 'Updated' returning title`).toEqual([{ title: 'Updated' }])
      expect(await tx`delete from jobs returning title`).toEqual([{ title: 'Updated' }])
    })
    expect(await runtime`select id from jobs`).toEqual([])
    await expect(runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      await tx`insert into customers (org_id, tradie_id, name, phone) values (${b.id}, ${a.id}, 'Forbidden', '0400111222')`
    })).rejects.toMatchObject({ code: '42501' })
    await expect(runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      await tx`update customers set org_id = ${b.id}`
    })).rejects.toMatchObject({ code: '42501' })
    expect(await runtime`select id from customers`).toEqual([])
    expect(await owner`select title from jobs where org_id = ${b.id}`).toEqual([{ title: 'Tenant B' }])
  })

  it('serialises concurrent enquiry replays per org with stable jobs and 409 on a mismatched key', async () => {
    const a = await account()
    const [b] = await owner`insert into organisations (name, kind, owner_id)
      values ('Second workspace', 'business', ${a.id}) returning id`
    const enquiryId = randomUUID()
    const payload = { enquiryId, customerName: 'Web enquiry', customerPhone: '0400222111', message: 'Service request', sourceChannel: 'search' }
    const accept = (orgId: string, key: string, id = enquiryId) => app.inject({
      method: 'POST', url: `/internal/orgs/${orgId}/jobs/from-enquiry`,
      headers: { ...serviceHeaders, 'idempotency-key': key }, payload: { ...payload, enquiryId: id },
    })
    const key = randomUUID()
    const responses = await Promise.all([accept(a.orgId, key), accept(a.orgId, key), accept(a.orgId, randomUUID())])
    for (const response of responses) expect(response.statusCode, response.body).toBeLessThan(300)
    expect(new Set(responses.map((response) => response.json().data.jobId)).size).toBe(1)
    expect(new Set(responses.map((response) => response.json().data.customerId)).size).toBe(1)
    expect((await accept(a.orgId, key, randomUUID())).statusCode).toBe(409)
    const other = await accept(b.id, key)
    expect(other.json().data.jobId).not.toBe(responses[0].json().data.jobId)
    expect(await owner`select org_id from jobs where enquiry_id = ${enquiryId}`).toHaveLength(2)
    const jobsResult = await app.inject({ method: 'GET', url: '/jobs', headers: a.auth })
    expect(jobsResult.statusCode, jobsResult.body).toBe(200)
    expect(jobsResult.body).toContain(responses[0].json().data.jobId)
    expect(jobsResult.body).not.toContain(other.json().data.jobId)
  })

  it('rolls back a new customer and key when the enquiry job write fails', async () => {
    const a = await account()
    const enquiryId = randomUUID()
    const key = randomUUID()
    const payload = { enquiryId, customerName: 'Rollback fixture', customerPhone: '0400333000', message: 'Service request' }
    const accept = () => app.inject({
      method: 'POST', url: `/internal/orgs/${a.orgId}/jobs/from-enquiry`,
      headers: { ...serviceHeaders, 'idempotency-key': key }, payload,
    })
    await owner.unsafe(
      `alter table jobs add constraint phase2_enquiry_rollback_fixture check (enquiry_id <> '${enquiryId}'::uuid) not valid`,
    )
    try {
      expect((await accept()).statusCode).toBe(500)
      expect(await owner`select id from customers where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select id from idempotency_keys where key = ${key}`).toEqual([])
    } finally {
      await owner`alter table jobs drop constraint phase2_enquiry_rollback_fixture`
    }
    expect((await accept()).statusCode).toBeLessThan(300)
    expect(await owner`select id from customers where org_id = ${a.orgId}`).toHaveLength(1)
  })

  it('preserves invoice numbers and the current profile when Solo promotes in place', async () => {
    const a = await account()
    const invoice = async () => app.inject({ method: 'POST', url: '/invoices',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...(await work(a.orgId, a.id, 'Invoice fixture')), items: [{ description: 'Test service', quantity: 1, unitPriceCents: 1000 }] },
    })
    const first = await invoice()
    expect(first.statusCode, first.body).toBe(201)
    const addMember = () => app.inject({ method: 'POST', url: '/admin/members/invite', headers: a.auth,
      payload: { email: 'member@example.test' } })
    for (const response of await Promise.all([addMember(), addMember()])) expect(response.statusCode, response.body).toBe(201)
    // organisation_kind enum order is personal < business
    expect(await owner`select id, kind from organisations where owner_id = ${a.id} order by kind`).toEqual([
      { id: expect.not.stringMatching(a.orgId), kind: 'personal' }, { id: a.orgId, kind: 'business' },
    ])
    expect(await owner`select id from profiles where org_id = ${a.orgId} and account_id = ${a.id}`).toEqual([{ id: a.profileId }])
    const second = await invoice()
    expect(second.statusCode, second.body).toBe(201)
    expect(await owner`select sequence_number from invoices where org_id = ${a.orgId} order by sequence_number`)
      .toEqual([{ sequence_number: 1 }, { sequence_number: 2 }])
  })

  it('sets an irreversible publication epoch for a suspended owner and keeps private identity outside snapshots', async () => {
    const a = await account()
    const patch = await app.inject({ method: 'PATCH', url: '/tradies/profile/storefront', headers: a.auth,
      payload: { name: 'Public work', publicPhone: '+61755550123', publicAddress: '10 Public St' } })
    expect(patch.statusCode, patch.body).toBe(200)
    const read = (kind: 'status' | 'snapshot') => app.inject({
      method: 'GET', url: `/internal/orgs/${a.orgId}/storefront-${kind}`, headers: serviceHeaders,
    })
    const active = await read('snapshot')
    expect(active.statusCode, active.body).toBe(200)
    expect(active.json().data).toMatchObject({ active: true, publicationEpoch: 0,
      profile: { name: 'Public work', phone: '+61755550123', address: '10 Public St', abn: null } })
    await owner`update tradies set is_active = false where id = ${a.id}`
    expect((await read('status')).json().data.active).toBe(false)
    await owner`update tradies set is_active = true where id = ${a.id}`
    expect((await read('status')).json().data).toEqual({ active: true, publicationEpoch: 1 })
    expect((await owner`select type from outbox where org_id = ${a.orgId} order by version`).map(({ type }) => type))
      .toEqual(['organization.updated', 'organization.suspended', 'organization.updated'])
    const { sql } = await import('drizzle-orm')
    const [{ leaked }] = await runtimeDb.execute<{ leaked: number }>(sql`select count(*)::int as leaked from jobs`)
    expect(leaked).toBe(0)
    await tenant.withTenant(a.orgId, () => runtimeDb.transaction(async (tx) => {
      const [row] = await tx.execute<{ org: string }>(sql`select current_setting('app.current_org_id') as org`)
      expect(row.org).toBe(a.orgId)
    }))
  })
  it('sees uncommitted subscription flags in the outbox and rolls back the subscription, version and event together', async () => {
    const a = await account()
    const plan = `fixture-${randomUUID()}`
    billingAccount = a.id
    await owner`insert into subscription_plans (code, display_name, price_cents, stripe_price_id)
      values (${plan}, 'Fixture', 0, ${plan})`
    await owner`insert into plan_entitlements (plan_code, entitlements) values (${plan}, '{"website": true}'::jsonb)`
    const subscription = {
      id: `sub_${randomUUID()}`, customer: `cus_${randomUUID()}`, items: { data: [] },
      status: 'active', metadata: { tradieId: a.id, planCode: plan }, trial_end: null, cancel_at_period_end: false,
    } as unknown as Stripe.Subscription
    const { sql } = await import('drizzle-orm')
    const { upsertTradieSubscriptionAndEmit } = await import('../../src/services/billing-webhook.service')
    const abort = new Error('Fixture rollback')
    const route = () => app.inject({
      url: `/internal/orgs/${a.orgId}/storefront-snapshot`, headers: serviceHeaders,
    })
    try {
      await expect(runtimeDb.transaction(async (tx) => {
        await upsertTradieSubscriptionAndEmit(tx, subscription)
        await tx.execute(sql`select set_config('app.current_org_id', ${a.orgId}, true)`)
        const [event] = await tx.execute<{ website: boolean; version: number }>(
          sql`select (payload->'flags'->>'website')::boolean as website, version from outbox where org_id = ${a.orgId}`,
        )
        expect(event).toEqual({ website: true, version: 1 })
        expect((await route()).json().data).toMatchObject({ version: 0 })
        expect(await owner`select * from tradie_subscriptions where tradie_id = ${a.id}`).toEqual([])
        throw abort
      })).rejects.toBe(abort)
      expect(await owner`select * from outbox where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select * from org_versions where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select * from tradie_subscriptions where tradie_id = ${a.id}`).toEqual([])
      await runtimeDb.transaction((tx) => upsertTradieSubscriptionAndEmit(tx, subscription))
      expect((await route()).json().data).toMatchObject({ version: 1, flags: { website: true } })
    } finally {
      billingAccount = undefined
      await owner`delete from tradie_subscriptions where tradie_id = ${a.id}`
      await owner`delete from subscription_plans where code = ${plan}`
    }
  })

})
