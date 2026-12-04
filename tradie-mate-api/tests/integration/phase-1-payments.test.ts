import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  intentCreate: vi.fn(), intentRetrieve: vi.fn(), tokenCreate: vi.fn(), subscriptionRetrieve: vi.fn(), notify: vi.fn(),
}))
vi.mock('../../src/config/stripe', async (importOriginal) => {
  const { stripe } = await importOriginal<typeof import('../../src/config/stripe')>()
  return { stripe: {
    webhooks: stripe.webhooks,
    paymentIntents: { create: mocks.intentCreate, retrieve: mocks.intentRetrieve },
    terminal: { connectionTokens: { create: mocks.tokenCreate } },
    subscriptions: { retrieve: mocks.subscriptionRetrieve },
  } }
})
vi.mock('../../src/services/pdf.service', () => ({ generateInvoicePdf: async () => ({ pdfUrl: 'https://example.test/invoice.pdf' }) }))
vi.mock('../../src/services/storage.service', () => ({ StorageService: { uploadSignature: async () => 'https://example.test/signature.png' } }))
vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: { geocodeAddress: async () => ({ latitude: 0, longitude: 0 }) } }))
vi.mock('../../src/services/notification.service', () => ({ NotificationService: { notifyTradie: mocks.notify } }))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('phase 1 invoice and payment integration', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let env: typeof import('../../src/config/env').env
  let stripe: typeof import('../../src/config/stripe').stripe
  let processStripeWebhook: typeof import('../../src/services/stripe-webhook.service').processStripeWebhook

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 4 })
    ;({ env } = await import('../../src/config/env'))
    ;({ stripe } = await import('../../src/config/stripe'))
    ;({ processStripeWebhook } = await import('../../src/services/stripe-webhook.service'))
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  async function actor() {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `phase1-${randomUUID()}@example.test`,
        password: 'LocalPhaseOneFixture!',
        first_name: 'Payment', last_name: 'Fixture', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    // Phase 1 fixtures assume AU GST invoices; stamp registration at the org (ADR-0044).
    await sql`update organisations set gst_registered = true where id = ${profile.org_id}`
    return {
      id: accountId as string, orgId: profile.org_id as string, profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  async function work(account: Awaited<ReturnType<typeof actor>>) {
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${account.orgId}, ${account.id}, 'Test Contact', '0400111222') returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${account.orgId}, ${account.id}, ${customer.id}, 'Test job', '1 Test St') returning id`
    return { jobId: job.id as string, customerId: customer.id as string }
  }

  function postInvoice(auth: Record<string, string>, workRefs: { jobId: string; customerId: string }, key?: string, price = 1000) {
    return api.inject({
      method: 'POST', url: '/invoices', headers: key ? { ...auth, 'idempotency-key': key } : auth,
      payload: { ...workRefs, items: [{ description: 'Work', quantity: 1, unitPriceCents: price }] },
    })
  }

  async function invoiceFixture() {
    const account = await actor()
    const job = await work(account)
    const response = await postInvoice(account.auth, job, randomUUID())
    expect(response.statusCode).toBe(201)
    return { ...account, ...job, invoiceId: response.json().data.id as string }
  }

  async function stripeFixture() {
    const fixture = await invoiceFixture()
    const stripeAccount = `acct_${randomUUID()}`
    const intentId = `pi_${randomUUID()}`
    const [provider] = await sql`insert into payment_provider_accounts
      (org_id, provider, external_account_id, status, capabilities, is_default)
      values (${fixture.orgId}, 'stripe', ${stripeAccount}, 'active', array['card_payments'], true) returning id`
    const [attempt] = await sql`insert into payment_attempts
      (org_id, invoice_id, provider_account_id, provider, external_id, amount_cents, method, status, request_id)
      values (${fixture.orgId}, ${fixture.invoiceId}, ${provider.id}, 'stripe', ${intentId},
        1100, 'card_present', 'processing', 'fixture') returning id`
    const intent = {
      id: intentId, status: 'succeeded', amount: 1100, amount_received: 1100, currency: 'aud',
      metadata: { invoice_id: fixture.invoiceId, payment_attempt_id: attempt.id }, transfer_data: null,
    }
    return { ...fixture, stripeAccount, intent, attemptId: attempt.id as string }
  }

  function deliver(event: object, path = '/webhooks/stripe', signed = true) {
    const raw = JSON.stringify(event)
    const signature = stripe.webhooks.generateTestHeaderString({ payload: raw, secret: env.STRIPE_WEBHOOK_SECRET })
    return api.inject({
      method: 'POST', url: path, payload: raw,
      headers: { 'content-type': 'application/json', 'stripe-signature': signed ? signature : 'invalid-signature' },
    })
  }

  async function postingState(invoice: string) {
    const [row] = await sql`select status, paid_cents, stripe_payment_intent_id,
      (select count(*)::int from payment_ledger where invoice_id = ${invoice}) as ledger,
      (select count(*)::int from payment_events where invoice_id = ${invoice}) as audit
      from invoices where id = ${invoice}`
    return row
  }

  it('defaults to active profiles and rejects cross-org invoice relationships at API and DB boundaries', async () => {
    expect(env.AUTH_REQUIRE_PROFILE).toBe('1')
    const owner = await actor()
    const foreign = await work(await actor())
    const own = await work(owner)
    const foreignJob = await postInvoice(owner.auth, { ...own, jobId: foreign.jobId }, randomUUID())
    const foreignCustomer = await postInvoice(owner.auth, { ...own, customerId: foreign.customerId }, randomUUID())
    expect(foreignJob.statusCode).toBe(404)
    expect(foreignJob.json().error.code).toBe('JOB_NOT_FOUND')
    expect(foreignCustomer.statusCode).toBe(404)
    expect(foreignCustomer.json().error.code).toBe('CUSTOMER_NOT_FOUND')

    await expect(sql`update jobs set customer_id = ${foreign.customerId} where id = ${own.jobId}`)
      .rejects.toMatchObject({ constraint_name: 'jobs_org_customer_fk' })
    await expect(sql`insert into invoices (org_id, tradie_id, job_id, customer_id, invoice_number, sequence_number,
      subtotal_cents, gst_cents, total_cents) values
      (${owner.orgId}, ${owner.id}, ${foreign.jobId}, ${own.customerId}, 'TEST', 99, 100, 10, 110)`)
      .rejects.toMatchObject({ constraint_name: 'invoices_org_job_fk' })
  })

  it('requires an invoice key, replays the 201 under simultaneous retries, and rejects a changed request', async () => {
    const owner = await actor()
    const own = await work(owner)
    const key = randomUUID()
    expect((await postInvoice(owner.auth, own)).statusCode).toBe(422)
    const [first, second] = await Promise.all([postInvoice(owner.auth, own, key), postInvoice(owner.auth, own, key)])
    expect(first.statusCode).toBe(201)
    expect(second.statusCode).toBe(201)
    expect(first.json()).toEqual(second.json())
    expect((await postInvoice(owner.auth, own, key, 1500)).statusCode).toBe(409)
    const [stored] = await sql`select count(*)::int as count from invoices where job_id = ${own.jobId}`
    expect(stored.count).toBe(1)
  })

  it('rejects card and missing methods on the manual routes and posts cash exactly once', async () => {
    const fixture = await invoiceFixture()
    for (const method of [undefined, 'CARD', 'STRIPE', 'STRIPE_TAP_TO_PAY', 'STRIPE_CARD']) {
      const payload = { invoiceId: fixture.invoiceId, paymentMethod: method }
      const online = await api.inject({ method: 'PATCH', url: `/invoices/${fixture.invoiceId}/paid`, headers: fixture.auth, payload })
      expect(online.statusCode).toBe(422)
      const offline = await api.inject({
        method: 'POST', url: '/sync', headers: fixture.auth,
        payload: { orgId: fixture.orgId, profileId: fixture.profileId, queue: [{ action: 'PAY_INVOICE', payload }] },
      })
      expect(offline.statusCode).toBe(422)
    }
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
    const requests = await Promise.all([1, 2].map(() => api.inject({
      method: 'POST', url: '/payments/record-cash', headers: fixture.auth, payload: { invoiceId: fixture.invoiceId },
    })))
    expect(requests.map(response => response.statusCode)).toEqual([200, 200])
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1, paid_cents: 1100 })
  })

  it('posts manual bank transfer with its own ledger kind', async () => {
    const fixture = await invoiceFixture()
    const response = await api.inject({
      method: 'PATCH', url: `/invoices/${fixture.invoiceId}/paid`, headers: fixture.auth, payload: { paymentMethod: 'BANK_TRANSFER' },
    })
    expect(response.statusCode).toBe(200)
    const [entry] = await sql`select kind, provider, recorded_by_profile_id from payment_ledger where invoice_id = ${fixture.invoiceId}`
    expect(entry).toMatchObject({ kind: 'bank_transfer', provider: 'manual', recorded_by_profile_id: fixture.profileId })
  })

  it('saves offline invoice and signature under the queued profile without marking the invoice paid', async () => {
    const account = await actor()
    const own = await work(account)
    const payload = {
      orgId: account.orgId,
      profileId: account.profileId,
      queue: [
        { action: 'CREATE_INVOICE', idempotencyKey: randomUUID(),
          payload: { ...own, invoiceId: own.jobId, items: [{ description: 'Work', quantity: 1, unitPriceCents: 1000 }] } },
        { action: 'SAVE_SIGNATURE', idempotencyKey: randomUUID(),
          payload: { invoiceId: own.jobId, signatureData: 'a'.repeat(220) } },
      ],
    }
    const rejected = await api.inject({
      method: 'POST', url: '/sync', headers: account.auth, payload: { ...payload, profileId: randomUUID() },
    })
    expect(rejected.statusCode).toBe(409)
    const accepted = await api.inject({ method: 'POST', url: '/sync', headers: account.auth, payload })
    expect(accepted.statusCode).toBe(200)
    expect(accepted.json().data.results.map((item: { status: string }) => item.status)).toEqual(['SUCCESS', 'SUCCESS'])
    expect(await postingState(own.jobId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
    const [invoice] = await sql`select signed_at, signature_url from invoices where id = ${own.jobId}`
    expect(invoice.signed_at).toBeTruthy()
    expect(invoice.signature_url).toBe('https://example.test/signature.png')
  })

  it('keeps enquiry customer matches isolated when two organisations share an owner', async () => {
    const primary = await actor()
    const own = await work(primary)
    const [other] = await sql`insert into organisations (owner_id, name, kind)
      values (${primary.id}, 'Other Organisation', 'business') returning id`
    const { JobFromEnquiryService } = await import('../../src/services/job-from-enquiry.service')
    const result = await JobFromEnquiryService.create({
      orgId: other.id, ownerId: primary.id, name: 'Other Organisation', timezone: 'Australia/Brisbane', isActive: true,
    }, {
      enquiryId: randomUUID(), customerPhone: '0400111222', customerName: 'Different customer', message: 'Repair the pipe',
    })
    expect(result.customerId).not.toBe(own.customerId)
    const [customer] = await sql`select org_id from customers where id = ${result.customerId}`
    expect(customer.org_id).toBe(other.id)
  })

  it('recovers a reserved intent after a lost Stripe response and scopes Terminal tokens to the org', async () => {
    const org = await invoiceFixture()
    const stripeAccount = `acct_${randomUUID()}`
    await sql`insert into payment_provider_accounts (org_id, provider, external_account_id, status, capabilities, is_default)
      values (${org.orgId}, 'stripe', ${stripeAccount}, 'active', array['card_payments'], true)`
    await sql`insert into tradie_subscriptions (tradie_id, plan_code, status) values (${org.id}, 'FREE', 'ACTIVE')`
    await sql`insert into entitlement_overrides (tradie_id, entitlements, reason)
      values (${org.id}, '{"tapToPayEnabled": true}'::jsonb, 'fixture')`
    mocks.tokenCreate.mockResolvedValueOnce({ secret: 'pst_test_fixture' })
    const terminal = await api.inject({ method: 'POST', url: '/payments/connection-token', headers: org.auth })
    expect(terminal.statusCode).toBe(200)
    expect(mocks.tokenCreate).toHaveBeenCalledWith({}, { stripeAccount })

    const pendingIntent = (metadata: Record<string, string>) => ({
      id: `pi_${org.invoiceId}`, status: 'requires_payment_method', amount: 1100, currency: 'aud',
      metadata, transfer_data: null, client_secret: 'test_fixture_secret',
    })
    mocks.intentCreate.mockRejectedValueOnce(new Error('Lost Stripe response'))
      .mockImplementationOnce((params: { metadata: Record<string, string> }) => pendingIntent(params.metadata))
    const start = () => api.inject({ method: 'POST', url: '/payments/tap-to-pay', headers: org.auth,
      payload: { invoiceId: org.invoiceId } })
    expect((await start()).statusCode).toBe(500)
    const retry = await start()
    expect(retry.statusCode).toBe(200)
    const [first, second] = mocks.intentCreate.mock.calls.slice(-2)
    expect(second).toEqual(first)
    expect(second[1]).toMatchObject({ stripeAccount, idempotencyKey: expect.stringMatching(/^invoice-payment:/) })
    const rows = await sql`select id, external_id from payment_attempts where invoice_id = ${org.invoiceId}`
    expect(rows).toHaveLength(1)
    mocks.intentRetrieve.mockResolvedValueOnce(pendingIntent({ invoice_id: org.invoiceId, payment_attempt_id: rows[0].id }))
    expect((await start()).json()).toEqual(retry.json())
    expect(mocks.intentRetrieve).toHaveBeenCalledWith(rows[0].external_id, {}, { stripeAccount })
  })

  it('deduplicates billing effects when both signed routes receive the same Stripe event', async () => {
    const org = await actor()
    await sql`insert into organisations (name, owner_id, kind) values ('Billing fixture', ${org.id}, 'business')`
    const subscription = {
      id: `sub_${randomUUID()}`, customer: `cus_${randomUUID()}`, items: { data: [] }, status: 'active',
      metadata: { tradieId: org.id, planCode: 'FREE' }, trial_end: null, cancel_at_period_end: false,
    }
    mocks.subscriptionRetrieve.mockResolvedValueOnce(subscription)
    const event = { id: `evt_${randomUUID()}`, type: 'customer.subscription.updated', data: { object: subscription } }
    const responses = await Promise.all([deliver(event), deliver(event, '/webhooks/stripe-billing')])
    expect(responses.map(response => response.statusCode)).toEqual([200, 200])
    await vi.waitFor(async () => {
      const rows = await sql`select status from raw_webhooks where event_id = ${event.id}`
      expect(rows).toEqual([{ status: 'processed' }])
    })
    expect(mocks.subscriptionRetrieve).toHaveBeenCalledWith(subscription.id)
    const subscriptions = await sql`select status from tradie_subscriptions where stripe_subscription_id = ${subscription.id}`
    expect(subscriptions).toEqual([{ status: 'ACTIVE' }])
    const events = await sql`select outbox.type from outbox join organisations on organisations.id = outbox.org_id
      where organisations.owner_id = ${org.id}`
    expect(events).toEqual([{ type: 'entitlements.changed' }, { type: 'entitlements.changed' }])
  })

  it('writes a signed webhook and client confirmation once under concurrency', async () => {
    const fixture = await stripeFixture()
    mocks.intentRetrieve.mockResolvedValueOnce(fixture.intent)
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: fixture.stripeAccount, data: { object: fixture.intent } }
    const [first, second, confirmed] = await Promise.all([
      deliver(event), deliver(event, '/webhooks/stripe-billing'),
      api.inject({ method: 'POST', url: '/payments/confirm', headers: fixture.auth,
        payload: { invoiceId: fixture.invoiceId, paymentIntentId: fixture.intent.id } }),
    ])
    expect([first.statusCode, second.statusCode, confirmed.statusCode]).toEqual([200, 200, 200])
    await vi.waitFor(async () => {
      const rows = await sql`select status from raw_webhooks where provider = 'stripe' and event_id = ${event.id}`
      expect(rows).toEqual([{ status: 'processed' }])
    })
    expect(await postingState(fixture.invoiceId)).toMatchObject({
      status: 'PAID', paid_cents: 1100, stripe_payment_intent_id: fixture.intent.id, ledger: 1, audit: 1,
    })
    const [attempt] = await sql`select status from payment_attempts where id = ${fixture.attemptId}`
    expect(attempt.status).toBe('succeeded')
    expect(mocks.intentRetrieve).toHaveBeenCalledWith(fixture.intent.id, {}, { stripeAccount: fixture.stripeAccount })
  })

  it('rolls back invoice, attempt and ledger if the final audit write fails, then replays the inbox', async () => {
    const fixture = await stripeFixture()
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: fixture.stripeAccount, data: { object: fixture.intent } }
    // The constraint applies only to this randomly generated fixture invoice.
    await sql.unsafe(`alter table payment_events add constraint phase_1_force_audit_failure check (invoice_id <> '${fixture.invoiceId}'::uuid) not valid`)
    let inboxId = ''
    try {
      expect((await deliver(event)).statusCode).toBe(200)
      await vi.waitFor(async () => {
        const [row] = await sql`select id, status, attempts_count from raw_webhooks where event_id = ${event.id}`
        expect(row).toMatchObject({ status: 'pending', attempts_count: 1 })
        inboxId = row.id
      })
      expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', paid_cents: 0, ledger: 0, audit: 0 })
      const [attempt] = await sql`select status from payment_attempts where id = ${fixture.attemptId}`
      expect(attempt.status).toBe('processing')
    } finally {
      await sql`alter table payment_events drop constraint phase_1_force_audit_failure`
    }
    expect(await processStripeWebhook(inboxId)).toBe('processed')
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1 })
  })

  it('rejects amount, currency, metadata and account mismatches before writing any settlement', async () => {
    const fixture = await stripeFixture()
    const cases = [
      { amount_received: 1000 },
      { currency: 'usd' },
      { metadata: {} },
      { transfer_data: { destination: 'acct_other' } },
    ]
    for (const overrides of cases) {
      mocks.intentRetrieve.mockResolvedValueOnce({ ...fixture.intent, ...overrides })
      const response = await api.inject({
        method: 'POST', url: '/payments/confirm', headers: fixture.auth,
        payload: { invoiceId: fixture.invoiceId, paymentIntentId: fixture.intent.id },
      })
      expect(response.statusCode).toBe(422)
      expect(response.json().error.code).toBe('PAYMENT_MISMATCH')
    }
    const wrongAccount = await actor()
    const otherStripe = `acct_${randomUUID()}`
    await sql`insert into payment_provider_accounts (org_id, provider, external_account_id, status, is_default)
      values (${wrongAccount.orgId}, 'stripe', ${otherStripe}, 'active', true)`
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: otherStripe, data: { object: fixture.intent } }
    expect((await deliver(event, '/webhooks/stripe', false)).statusCode).toBe(400)
    expect(await sql`select id from raw_webhooks where event_id = ${event.id}`).toHaveLength(0)
    expect((await deliver(event)).statusCode).toBe(200)
    await vi.waitFor(async () => {
      const [row] = await sql`select status from raw_webhooks where event_id = ${event.id}`
      expect(row?.status).toBe('failed')
    })
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
  })
})
