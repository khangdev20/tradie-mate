import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deployRelease, validateManifest } from './dokploy-release.mjs'

const repo = 'khangdev20/tradie-mate'
const names = ['core-api', 'business-api', 'core-worker', 'business-worker', 'website', 'business-panel']
const ids = Object.fromEntries(names.map((name, index) => [name, String(index + 1)]))
const env = {
  GITHUB_REPOSITORY: repo,
  DOKPLOY_RELEASE_ENABLED: 'true',
  DOKPLOY_URL: 'https://dokploy.example.com',
  DOKPLOY_APPLICATION_IDS: JSON.stringify(ids),
  DOKPLOY_API_TOKEN: 'fixture-api-token',
  GHCR_PULL_USER: 'fixture-user',
  GHCR_PULL_TOKEN: 'fixture-pull-token',
}
const runtime = [
  'DATABASE_URL', 'DIRECT_DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'EMAIL_FROM',
  'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY',
  'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM_NUMBER', 'XERO_CLIENT_ID', 'XERO_CLIENT_SECRET', 'ATO_ABN_API_GUID',
  'BUSINESS_DATABASE_URL', 'BUSINESS_REDIS_URL', 'CORE_API_URL', 'INTERNAL_SERVICE_TOKEN',
  'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET',
  'OUTBOX_WEBHOOK_SECRET', 'PANEL_URL', 'STOREFRONT_RATE_SECRET', 'BUSINESS_WEBHOOK_URL', 'SITE_BASE_DOMAIN',
]

function manifest(version, digit) {
  return {
    version,
    commit: digit.repeat(40),
    images: Object.fromEntries(names.map(name => [
      name, 'ghcr.io/' + repo + '/' + name + '@sha256:' + digit.repeat(64),
    ])),
  }
}

function fixture({ missing = '', failing = '', unhealthy = '' } = {}) {
  const mutations = []
  const deployed = new Map()
  const health = []
  const applications = Object.fromEntries(names.map(name => [ids[name], {
    name,
    appName: name,
    environment: { name: 'production', project: { name: 'TradieMate' } },
    env: runtime.filter(key => key !== missing).map(key => key + '=fixture').join('\n'),
  }]))

  async function request(target, options) {
    const url = new URL(target)
    if (url.hostname !== 'dokploy.example.com') {
      health.push(url.hostname)
      assert.equal(options.headers, undefined)
      if (url.hostname === unhealthy) return new Response('unavailable', { status: 503 })
      if (url.hostname.startsWith('sites.')) {
        return Response.redirect('https://tradiemate.khangvo.dev/sign-in', 307)
      }
      return new Response('healthy')
    }
    assert.equal(options.headers['x-api-key'], env.DOKPLOY_API_TOKEN)
    const body = options.body ? JSON.parse(options.body) : null
    const id = body?.applicationId ?? url.searchParams.get('applicationId')
    const app = applications[id]
    switch (url.pathname) {
      case '/api/application.one':
        return Response.json(app)
      case '/api/deployment.all':
        return Response.json(deployed.has(app.name) ? [deployed.get(app.name)] : [])
      case '/api/docker.getContainersByAppNameMatch': {
        const name = url.searchParams.get('appName')
        const containerId = deployed.has(name) ? 'new-' + name : 'old-' + name
        return Response.json([{ state: 'running', containerId }])
      }
      case '/api/application.saveDockerProvider':
        mutations.push([app.name, body.dockerImage])
        app.dockerImage = body.dockerImage
        return Response.json(true)
      case '/api/application.deploy':
        deployed.set(app.name, { title: body.title, status: app.name === failing ? 'error' : 'done' })
        return Response.json(true)
      default:
        assert.fail('Unexpected request to ' + url.pathname)
    }
  }

  return { request, mutations, health }
}

test('manifest requires six immutable references from this repository', () => {
  const release = manifest('v1.2.3', 'a')
  assert.equal(validateManifest(release, release.version, repo), release)
  assert.throws(() => validateManifest(release, 'v01.2.3', repo), /form vX.Y.Z/)
  assert.throws(() => validateManifest(release, 'v1.2.2', repo), /version or commit/)
  const wrongImage = { ...release, images: { ...release.images, website: 'ghcr.io/' + repo + '/website:latest' } }
  assert.throws(() => validateManifest(wrongImage, release.version, repo), /unexpected image reference/)
  const missingImage = { ...release, images: { website: release.images.website } }
  assert.throws(() => validateManifest(missingImage, release.version, repo), /all six images/)
})

test('production gate and missing runtime variables prevent all changes', async () => {
  const release = manifest('v1.0.0', 'a')
  const request = () => assert.fail('disabled rollout made a request')
  await assert.rejects(deployRelease(release, release.version, { ...env, DOKPLOY_RELEASE_ENABLED: '' }, request), /disabled/)

  const dokploy = fixture({ missing: 'REDIS_URL' })
  await assert.rejects(deployRelease(release, release.version, env, dokploy.request), /core-api: REDIS_URL/)
  assert.deepEqual(dokploy.mutations, [])
})

test('an unsuccessful deployment stops subsequent services', async () => {
  const dokploy = fixture({ failing: 'business-api' })
  const release = manifest('v1.0.1', 'b')
  await assert.rejects(deployRelease(release, release.version, env, dokploy.request), /business-api release v1.0.1 failed/)
  assert.deepEqual(dokploy.mutations.map(([name]) => name), names.slice(0, 2))
})

test('failed health checks stop rollout even when Dokploy reports success', async () => {
  const dokploy = fixture({ unhealthy: 'business-api.tradiemate.khangvo.dev' })
  const release = manifest('v1.0.1', 'b')
  await assert.rejects(
    deployRelease(release, release.version, env, dokploy.request, async () => {}),
    /Timed out waiting for business-api health check/,
  )
  assert.deepEqual(dokploy.mutations.map(([name]) => name), names.slice(0, 2))
})

test('a previously published version restores its recorded digests', async () => {
  const dokploy = fixture()
  const olderRelease = manifest('v1.0.0', 'a')
  await deployRelease(olderRelease, olderRelease.version, env, dokploy.request, async () => {})
  assert.deepEqual(dokploy.mutations, Object.entries(olderRelease.images))
  assert.deepEqual(dokploy.health, [
    'api.tradiemate.khangvo.dev', 'business-api.tradiemate.khangvo.dev',
    'tradiemate.khangvo.dev', 'sites.tradiemate.khangvo.dev',
  ])
})
