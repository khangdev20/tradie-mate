import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const coreEnv = [
  'DATABASE_URL', 'DIRECT_DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'EMAIL_FROM',
  'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY',
  'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM_NUMBER', 'XERO_CLIENT_ID', 'XERO_CLIENT_SECRET', 'ATO_ABN_API_GUID',
]
const businessEnv = [
  'BUSINESS_DATABASE_URL', 'BUSINESS_REDIS_URL', 'CORE_API_URL', 'INTERNAL_SERVICE_TOKEN',
  'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET',
]
const web = 'https://tradiemate.khangvo.dev'
const services = {
  'core-api': {
    env: [...coreEnv, 'INTERNAL_SERVICE_TOKEN'],
    health: 'https://api.tradiemate.khangvo.dev/health',
  },
  'business-api': {
    env: [...businessEnv, 'OUTBOX_WEBHOOK_SECRET', 'PANEL_URL', 'STOREFRONT_RATE_SECRET'],
    health: 'https://business-api.tradiemate.khangvo.dev/health',
  },
  'core-worker': { env: [...coreEnv, 'OUTBOX_WEBHOOK_SECRET', 'BUSINESS_WEBHOOK_URL'], worker: true },
  'business-worker': { env: [...businessEnv, 'SITE_BASE_DOMAIN'], worker: true },
  website: { env: [], health: web },
  'business-panel': { env: [], health: 'https://sites.tradiemate.khangvo.dev/sign-in', redirect: web },
}
const serviceNames = Object.keys(services)
const digestPattern = /^sha256:[0-9a-f]{64}$/

export function checkVersion(version) {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version ?? '')) {
    throw new Error('Expected a release version in the form vX.Y.Z.')
  }
}

function repositoryName(repo) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? '')) {
    throw new Error('GITHUB_REPOSITORY must identify the release repository.')
  }
  return repo.toLowerCase()
}

export function validateManifest(manifest, version, repo) {
  checkVersion(version)
  const repository = repositoryName(repo)
  if (!manifest || manifest.version !== version || !/^[0-9a-f]{40}$/.test(manifest.commit ?? '')) {
    throw new Error('Release manifest version or commit is invalid.')
  }
  const entries = Object.entries(manifest.images ?? {})
  if (entries.length !== serviceNames.length) throw new Error('Release manifest must record all six images.')
  for (const [service, image] of entries) {
    const [reference, digest] = typeof image === 'string' ? image.split('@') : []
    const expected = 'ghcr.io/' + repository + '/' + service
    if (!Object.hasOwn(services, service) || reference !== expected ||
        !digestPattern.test(digest ?? '') || image !== expected + '@' + digest) {
      throw new Error('Release manifest contains an unexpected image reference.')
    }
  }
  return manifest
}

async function makeManifest(version, commit, directory, repo) {
  checkVersion(version)
  const repository = repositoryName(repo)
  const entries = await Promise.all(serviceNames.map(async (service) => {
    const digest = (await readFile(join(directory, service + '.digest'), 'utf8')).trim()
    return [service, 'ghcr.io/' + repository + '/' + service + '@' + digest]
  }))
  return validateManifest({ version, commit, images: Object.fromEntries(entries) }, version, repo)
}

function productionConfig(env) {
  for (const key of ['DOKPLOY_URL', 'DOKPLOY_APPLICATION_IDS', 'DOKPLOY_API_TOKEN', 'GHCR_PULL_USER', 'GHCR_PULL_TOKEN']) {
    if (!env[key]?.trim()) throw new Error('Configure ' + key + ' in the production environment.')
  }
  const url = new URL(env.DOKPLOY_URL)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('DOKPLOY_URL must be an HTTPS origin.')
  }
  let ids
  try { ids = JSON.parse(env.DOKPLOY_APPLICATION_IDS) } catch {
    throw new Error('DOKPLOY_APPLICATION_IDS must be a JSON object.')
  }
  if (!ids || Object.keys(ids).length !== serviceNames.length ||
      !serviceNames.every(name => typeof ids[name] === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(ids[name])) ||
      new Set(Object.values(ids)).size !== serviceNames.length) {
    throw new Error('Configure one unique Dokploy application ID for each release service.')
  }
  return { url, ids }
}

function createClient(url, apiKey, request) {
  return async (procedure, { query, body } = {}) => {
    const target = new URL('/api/' + procedure, url)
    if (query) target.search = new URLSearchParams(query).toString()
    const response = await request(target, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-api-key': apiKey, ...(body && { 'content-type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error('Dokploy ' + procedure + ' returned HTTP ' + response.status + '.')
    return (await response.text()) || null
  }
}

async function getJson(call, procedure, query) {
  const text = await call(procedure, { query })
  try { return JSON.parse(text) } catch {
    throw new Error('Dokploy ' + procedure + ' returned an unexpected response.')
  }
}

async function getDeployments(call, applicationId) {
  const rows = await getJson(call, 'deployment.all', { applicationId })
  if (!Array.isArray(rows)) throw new Error('Dokploy did not return a deployment list.')
  return rows
}

async function getApplication(call, applicationId, name) {
  const app = await getJson(call, 'application.one', { applicationId })
  if (app?.name !== name || app.environment?.name !== 'production' || app.environment?.project?.name !== 'TradieMate') {
    throw new Error(name + ' does not match an application in TradieMate production.')
  }
  return app
}

function checkRuntime(app, config) {
  const present = new Set()
  for (const line of (app.env ?? '').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.+?)\s*$/)
    if (match && !['""', "''"].includes(match[2])) present.add(match[1])
  }
  return config.env.filter(key => !present.has(key))
}

async function poll(label, attempts, probe, pause) {
  for (let i = 0; i < attempts; i++) {
    if (await probe()) return
    if (i < attempts - 1) await pause(10_000)
  }
  throw new Error('Timed out waiting for ' + label + '.')
}

async function checkEndpoint(config, request) {
  const response = await request(config.health, { redirect: 'manual', signal: AbortSignal.timeout(10_000) })
  if (config.redirect) {
    const location = response.headers.get('location')
    if (!location || response.status < 300 || response.status >= 400) return false
    const destination = new URL(location, config.health)
    return destination.origin === config.redirect && destination.pathname === '/sign-in'
  }
  return response.ok
}

async function runningContainers(call, app) {
  const query = { appName: app.appName, ...(app.serverId && { serverId: app.serverId }) }
  const containers = await getJson(call, 'docker.getContainersByAppNameMatch', query)
  if (!Array.isArray(containers)) throw new Error('Dokploy did not return a container list.')
  return containers.filter(row => row.state === 'running' && row.containerId)
}

export async function deployRelease(manifest, version, env, request = fetch, pause = sleep) {
  validateManifest(manifest, version, env.GITHUB_REPOSITORY)
  if (env.DOKPLOY_RELEASE_ENABLED !== 'true') throw new Error('Production release is disabled.')
  const { url, ids } = productionConfig(env)
  const call = createClient(url, env.DOKPLOY_API_TOKEN, request)
  const apps = new Map()
  const missing = []
  for (const name of serviceNames) {
    const app = await getApplication(call, ids[name], name)
    const absent = checkRuntime(app, services[name])
    if (absent.length) missing.push(name + ': ' + absent.join(', '))
    if ((await getDeployments(call, ids[name])).some(row => ['running', 'queued'].includes(row.status))) {
      throw new Error(name + ' already has a deployment in progress.')
    }
    apps.set(name, app)
  }
  if (missing.length) throw new Error('Configure runtime variables in Dokploy before release:\n' + missing.join('\n'))

  for (const name of serviceNames) {
    const applicationId = ids[name]
    const config = services[name]
    const app = apps.get(name)
    const dockerImage = manifest.images[name]
    const before = config.worker && app.dockerImage !== dockerImage
      ? new Set((await runningContainers(call, app)).map(row => row.containerId))
      : new Set()
    const title = 'Release ' + version + ' (' + (env.GITHUB_RUN_ID ?? 'local') + '.' + (env.GITHUB_RUN_ATTEMPT ?? '1') + ')'
    await call('application.saveDockerProvider', {
      body: { applicationId, dockerImage, username: env.GHCR_PULL_USER, password: env.GHCR_PULL_TOKEN, registryUrl: 'ghcr.io' },
    })
    await call('application.deploy', { body: { applicationId, title, description: manifest.commit } })
    await poll(name + ' deployment', 45, async () => {
      const row = (await getDeployments(call, applicationId)).find(entry => entry.title === title)
      if (row?.status === 'error') throw new Error(name + ' release ' + version + ' failed in Dokploy.')
      return row?.status === 'done'
    }, pause)
    if ((await getApplication(call, applicationId, name)).dockerImage !== dockerImage) {
      throw new Error(name + ' no longer points to the release image.')
    }
    if (config.worker) {
      await poll(name + ' worker to start', 18, async () => {
        const current = (await runningContainers(call, app)).find(row => !before.has(row.containerId))
        if (!current) return false
        await pause(10_000)
        return (await runningContainers(call, app)).some(row => row.containerId === current.containerId)
      }, pause)
    } else {
      await poll(name + ' health check', 18, () => checkEndpoint(config, request).catch(() => false), pause)
    }
    console.log(name + ' ' + version + ' verified')
  }
}

async function main([command, ...args]) {
  if (command === 'check-version') return checkVersion(args[0])
  if (command === 'manifest') {
    const [version, commit, directory] = args
    const manifest = await makeManifest(version, commit, directory, process.env.GITHUB_REPOSITORY)
    console.log(JSON.stringify(manifest, null, 2))
    return
  }
  if (command === 'deploy') {
    const [path, version] = args
    const manifest = JSON.parse(await readFile(path, 'utf8'))
    return deployRelease(manifest, version, process.env)
  }
  throw new Error('Use check-version, manifest, or deploy.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
