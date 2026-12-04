import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const envModule = resolve(__dirname, '../src/config/env.ts')
const tsx = resolve(__dirname, '../../../node_modules/tsx/dist/loader.mjs')
const dirs: string[] = []

/** Valid loopback values for every required variable, so only the guard decides the outcome. */
const localEnv: Record<string, string> = {
  BUSINESS_DATABASE_URL: 'postgres://u:p@127.0.0.1:55432/business',
  STOREFRONT_RATE_SECRET: 'storefront-rate-secret-at-least-32-chars',
  BUSINESS_REDIS_URL: 'redis://127.0.0.1:6390',
  CORE_API_URL: 'http://localhost:3000',
  OUTBOX_WEBHOOK_SECRET: 'outbox-webhook-secret-at-least-32-chars',
  INTERNAL_SERVICE_TOKEN: 'internal-service-token-at-least-32-chars',
  R2_ACCOUNT_ID: 'test', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test', R2_BUCKET: 'test',
  PANEL_URL: 'http://localhost:3002',
}

/** Runs env.ts in a fresh process whose working directory holds the given .env file. */
function loadEnvModule(dotenv: string, extra: Record<string, string> = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'business-api-env-guard-'))
  dirs.push(cwd)
  writeFileSync(join(cwd, '.env'), dotenv)
  const script = `await import(${JSON.stringify(envModule)}); console.log('MARKER=' + (process.env.GUARD_MARKER ?? 'unset'))`
  return spawnSync(process.execPath, ['--import', tsx, '--input-type=module', '-e', script], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', ...localEnv, ...extra },
  })
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('test database guard (api env)', () => {
  it('does not load .env under NODE_ENV=test', () => {
    const result = loadEnvModule('GUARD_MARKER=from-dotenv\n')
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('MARKER=unset')
  })

  it('exits when the Business database URL is not loopback', () => {
    const result = loadEnvModule('', { BUSINESS_DATABASE_URL: 'postgres://u:p@ep-cool-1.aws.neon.tech/business' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('BUSINESS_DATABASE_URL')
    expect(result.stderr).not.toContain('neon.tech')
  })

  it('exits when the Business Redis URL is not loopback', () => {
    const result = loadEnvModule('', { BUSINESS_REDIS_URL: 'rediss://cache.upstash.io:6379' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('BUSINESS_REDIS_URL')
  })
})
