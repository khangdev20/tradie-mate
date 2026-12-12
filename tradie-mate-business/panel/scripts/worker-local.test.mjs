import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import * as schema from '@tradiemate/business-db/schema'
import { BUSINESS_QUEUES, signPayload } from '@tradiemate/contracts'
import { Queue } from 'bullmq'
import { eq, inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import Redis from 'ioredis'
import postgres from 'postgres'
import { unstable_dev } from 'wrangler'

function loopbackUrl(name, protocols) {
  const value = process.env[name]
  assert.ok(value, `${name} must point to a disposable local fixture`)
  const url = new URL(value)
  assert.ok(protocols.includes(url.protocol) && url.hostname === '127.0.0.1', `${name} must use 127.0.0.1`)
  return value
}

function fetchHost(port, hostname, path, { method = 'GET', body, headers } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { host: hostname, ...headers } }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('error', reject)
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }))
    })
    req.on('error', reject)
    req.setTimeout(10_000, () => req.destroy(new Error('Worker response timed out')))
    req.end(body)
  })
}

test('one Worker serves the Panel, tenant-scoped Business API, webhook and gated storefront', { timeout: 120_000 }, async () => {
  const database = loopbackUrl('WORKER_TEST_DATABASE_URL', ['postgres:', 'postgresql:'])
  const ownerUrl = loopbackUrl('WORKER_TEST_OWNER_DATABASE_URL', ['postgres:', 'postgresql:'])
  const redis = loopbackUrl('WORKER_TEST_REDIS_URL', ['redis:', 'rediss:'])
  const fixture = await mkdtemp(join(tmpdir(), 'business-worker-smoke-'))
  const ownerClient = postgres(ownerUrl, { prepare: false })
  const owner = drizzle(ownerClient, { schema })
  const session = { accountId: randomUUID(), profileId: randomUUID(), orgId: randomUUID(), role: 'owner',
    expiresAt: new Date(Date.now() + 300_000).toISOString() }
  const otherSession = { ...session, accountId: randomUUID(), profileId: randomUUID(), orgId: randomUUID() }
  const siteId = randomUUID()
  const otherSiteId = randomUUID()
  const slug = `worker-${siteId.slice(0, 8)}`
  const publicHost = `${slug}.tradiemate.site`
  const prefix = `fixtures/${siteId}/`
  const templateId = `worker-test-${siteId.slice(0, 8)}`
  let active = true
  let coreAvailable = true
  const webhookSecret = 'worker-fixture-webhook-secret-minimum-32'
  const serviceToken = 'worker-fixture-core-token-minimum-32'
  const core = createServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${serviceToken}`) {
      res.writeHead(401).end()
      return
    }
    let data
    if (req.url === '/internal/sessions/resolve') {
      let credential = ''
      for await (const part of req) credential += part
      data = JSON.parse(credential).credential === 'other-fixture' ? otherSession : session
    }
    if (req.url.startsWith(`/internal/accounts/${session.accountId}/panel-context`)) data = { orgName: 'Worker fixture', profiles: [] }
    if (req.url === `/internal/orgs/${session.orgId}/entitlements`) data = { version: 1, flags: { website: true } }
    if (req.url === `/internal/orgs/${session.orgId}/storefront-status`) {
      if (!coreAvailable) {
        res.writeHead(503).end()
        return
      }
      data = { active, publicationEpoch: 0 }
    }
    if (!data) {
      res.writeHead(404).end()
      return
    }
    req.resume()
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ success: true, data }))
  })
  const redisClient = new Redis(redis, { maxRetriesPerRequest: 0, retryStrategy: () => null })
  const queue = new Queue(BUSINESS_QUEUES.applyEvent, { connection: redisClient })
  let worker
  const panelHost = 'localhost'
  try {
    await owner.insert(schema.templates).values({
      id: templateId, name: 'Worker fixture', status: 'live',
      preset: { templateId, sections: [], theme: { brandColor: '#285A3B', buttonShape: 'rounded', stickyCallBar: false } },
    })
    const document = { schemaVersion: 2, slug, templateId, layout: [], content: {}, themeOverrides: {} }
    await owner.insert(schema.sites).values([
      { id: siteId, slug, orgId: session.orgId, templateId, draft: document },
      { id: otherSiteId, slug: `${slug}-other`, orgId: otherSession.orgId, templateId, draft: document },
    ])
    await owner.insert(schema.entitlementsCache).values({ orgId: session.orgId, flags: { website: true }, version: 1 })
    const [version] = await owner.insert(schema.siteVersions).values({
      orgId: session.orgId, siteId, number: 1, document, buildStatus: 'succeeded', r2Prefix: prefix,
    }).returning()
    await owner.update(schema.sites).set({ status: 'live', publishedVersionId: version.id }).where(eq(schema.sites.id, siteId))

    core.listen(0, '127.0.0.1')
    await once(core, 'listening')
    const config = join(fixture, 'wrangler.json')
    const entry = resolve('.open-next/worker.js')
    const workerConfig = {
      name: 'business-panel-local-test',
      main: entry,
      compatibility_date: '2026-10-06',
      compatibility_flags: ['nodejs_compat'],
      assets: { binding: 'ASSETS', directory: resolve('.open-next/assets'), run_worker_first: true },
      r2_buckets: [{ binding: 'PUBLISHED_SITES', bucket_name: 'business-sites-fixture' }],
      vars: {
        BUSINESS_LOCAL_PREVIEW: '1', BUSINESS_DATABASE_URL: database, BUSINESS_REDIS_URL: redis,
        CORE_API_URL: `http://127.0.0.1:${core.address().port}`, PANEL_URL: `http://${panelHost}`,
        CORE_AUTH_URL: `http://127.0.0.1:${core.address().port}/api/auth`, NEXT_PUBLIC_WEB_URL: `http://${panelHost}`,
        INTERNAL_SERVICE_TOKEN: serviceToken, OUTBOX_WEBHOOK_SECRET: webhookSecret,
        STOREFRONT_RATE_SECRET: 'worker-fixture-rate-secret-minimum-32',
        R2_ACCOUNT_ID: 'fixture', R2_ACCESS_KEY_ID: 'fixture', R2_SECRET_ACCESS_KEY: 'fixture', R2_BUCKET: 'fixture',
      },
    }
    await writeFile(config, JSON.stringify(workerConfig))
    const persistTo = join(fixture, 'storage')
    const html = join(fixture, 'index.html')
    await writeFile(html, '<main><h1>Published Worker fixture</h1></main>')
    execFileSync('wrangler', ['r2', 'object', 'put', `business-sites-fixture/${prefix}index.html`,
      '--local', '--persist-to', persistTo, '--config', config, '--file', html, '--content-type', 'text/html'],
    { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } })
    const startWorker = () => unstable_dev(entry, {
      config, local: true, ip: '127.0.0.1', port: 0, inspect: false, persist: true, persistTo,
      experimental: { disableDevRegistry: true, disableExperimentalWarning: true },
    })
    worker = await startWorker()

    const call = (path, options = {}) => fetchHost(worker.port, panelHost, path, options)
    const page = await call('/sites')
    assert.equal(page.status, 200, page.text)
    assert.match(page.text, /TradieMate Business/)
    const script = page.text.match(/src="(\/_next\/static\/[^" ]+\.js)"/)?.[1]
    assert.ok(script, 'Expected a Panel JavaScript bundle')
    assert.equal((await call(script)).status, 200)
    assert.equal((await fetchHost(worker.port, 'unverified.example.test', script)).status, 404)
    const health = await call('/health')
    assert.equal(health.status, 200, health.text)
    assert.deepEqual(JSON.parse(health.text).checks, { postgres: 'ok', redis: 'ok' })
    assert.equal((await call('/docs/openapi.json')).status, 200)
    assert.equal((await call('/v1/me')).status, 401)
    const me = await call('/v1/me', { headers: { authorization: 'Bearer local-fixture' } })
    assert.equal(me.status, 200, me.text)
    assert.equal(JSON.parse(me.text).orgId, session.orgId)
    assert.match(me.headers['cache-control'], /no-store/)
    const sites = await Promise.all(['local-fixture', 'other-fixture'].map((token) =>
      call('/v1/sites', { headers: { authorization: `Bearer ${token}` } })))
    assert.deepEqual(sites.map((response) => response.status), [200, 200])
    assert.deepEqual(sites.map((response) => JSON.parse(response.text).sites.map(({ id }) => id)), [[siteId], [otherSiteId]])
    const assetBody = JSON.stringify({ kind: 'photo', contentType: 'image/jpeg' })
    const asset = await call(`/v1/sites/${siteId}/assets`, { method: 'POST', body: assetBody, headers: {
      Authorization: 'Bearer local-fixture', 'X-Expected-Profile-Id': session.profileId,
      'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(assetBody),
    } })
    assert.equal(asset.status, 200, asset.text)
    const uploadUrl = new URL(JSON.parse(asset.text).uploadUrl)
    assert.equal(uploadUrl.hostname, 'fixture.r2.cloudflarestorage.com')
    assert.ok(uploadUrl.searchParams.get('X-Amz-Signature'))
    const storefront = await fetchHost(worker.port, 'unverified.example.test', '/v1/me')
    assert.equal(storefront.status, 404)
    const published = await fetchHost(worker.port, publicHost, '/')
    assert.equal(published.status, 200, published.text)
    assert.match(published.text, /Published Worker fixture/)
    assert.match(published.headers['cache-control'], /no-store/)
    const form = new URLSearchParams({ name: 'Fixture visitor', phone: '0400555555', message: 'Please quote' }).toString()
    for (let index = 0; index < 6; index++) {
      const response = await fetchHost(worker.port, publicHost, '/public/enquiries', { method: 'POST', body: form, headers: {
        'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(form),
      } })
      assert.equal(response.status, index === 5 ? 429 : 200, response.text)
      if (index === 5) assert.ok(Number(response.headers['retry-after']) > 0)
    }
    active = false
    assert.equal((await fetchHost(worker.port, publicHost, '/')).status, 404)
    coreAvailable = false
    const unavailable = await fetchHost(worker.port, publicHost, '/')
    assert.equal(unavailable.status, 503)
    assert.match(unavailable.text, /<h1>Site unavailable<\/h1>/)

    const event = { id: randomUUID(), type: 'entitlements.changed', orgId: session.orgId,
      version: 1, occurredAt: new Date().toISOString(), flags: { website: true } }
    const raw = JSON.stringify(event, null, 2)
    const deliver = (signature) => call('/events/core', { method: 'POST', body: raw, headers: {
      'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(raw), 'X-Tradiemate-Signature': signature,
    } })
    assert.equal((await deliver('sha256=invalid')).status, 401)
    assert.equal(await queue.getJob(event.id), undefined)
    const delivered = await deliver(signPayload(raw, webhookSecret))
    assert.equal(delivered.status, 200, delivered.text)
    assert.equal((await deliver(signPayload(raw, webhookSecret))).status, 200)
    const job = await queue.getJob(event.id)
    assert.deepEqual(job?.data, { kind: 'core-event', raw: event })
    await job.remove()

    const runtimeUser = decodeURIComponent(new URL(database).username)
    let sockets
    for (let attempt = 0; attempt < 20; attempt++) {
      const [result] = await ownerClient`select count(*)::int as sockets from pg_stat_activity where datname = current_database() and usename = ${runtimeUser}`
      sockets = result.sockets
      if (sockets === 0) break
      await delay(25)
    }
    assert.equal(sockets, 0, 'Worker request sockets should close while the Worker is still running')

    await worker.stop()
    worker = undefined
    await writeFile(config, JSON.stringify({ ...workerConfig, r2_buckets: [] }))
    worker = await startWorker()
    assert.equal((await call('/sites')).status, 503, 'The combined Worker requires its Business bindings')
  } finally {
    try { await worker?.stop() } finally {
      try { await queue.close() } finally {
        redisClient.disconnect()
        if (core.listening) { core.close(); await once(core, 'close') }
        try {
          await owner.delete(schema.sites).where(inArray(schema.sites.id, [siteId, otherSiteId]))
          await owner.delete(schema.entitlementsCache).where(eq(schema.entitlementsCache.orgId, session.orgId))
          await owner.delete(schema.templates).where(eq(schema.templates.id, templateId))
        } finally {
          await ownerClient.end()
          await rm(fixture, { recursive: true, force: true })
        }
      }
    }
  }
})
