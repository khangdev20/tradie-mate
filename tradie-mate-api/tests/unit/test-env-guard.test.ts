import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isLoopbackUrl, nonLoopbackTestUrls } from '@tradiemate/contracts/test-env'

const envModule = resolve(__dirname, '../../src/config/env.ts')
const tsx = resolve(__dirname, '../../../node_modules/tsx/dist/loader.mjs')
const dirs: string[] = []

/** Runs env.ts in a fresh process whose working directory holds the given .env file. */
function loadEnvModule(dotenv: string, extra: Record<string, string> = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'core-env-guard-'))
  dirs.push(cwd)
  writeFileSync(join(cwd, '.env'), dotenv)
  const script = `await import(${JSON.stringify(envModule)}); console.log('MARKER=' + (process.env.GUARD_MARKER ?? 'unset'))`
  return spawnSync(process.execPath, ['--import', tsx, '--input-type=module', '-e', script], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', ...extra },
  })
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('test database guard', () => {
  it('accepts only loopback hosts', () => {
    expect(isLoopbackUrl('postgres://u:p@localhost:5432/db')).toBe(true)
    expect(isLoopbackUrl('postgres://u:p@127.0.0.1:5432/db')).toBe(true)
    expect(isLoopbackUrl('postgres://u:p@[::1]:5432/db')).toBe(true)
    expect(isLoopbackUrl('redis://127.0.0.1:6390')).toBe(true)
    expect(isLoopbackUrl('postgres://u:p@ep-cool-1.ap-southeast-2.aws.neon.tech/db?sslmode=require')).toBe(false)
    expect(isLoopbackUrl('postgres://u:p@localhost.evil.example/db')).toBe(false)
    expect(isLoopbackUrl('postgres://u:p@127.0.0.2/db')).toBe(false)
    expect(isLoopbackUrl('not a url')).toBe(false)
  })

  it('names every database or Redis variable that points away from loopback', () => {
    expect(nonLoopbackTestUrls({
      DATABASE_URL: 'postgres://u:p@db.neon.tech/x',
      DIRECT_DATABASE_URL: 'postgres://u:p@localhost/x',
      BUSINESS_DATABASE_URL: 'postgres://u:p@remote.example/x',
      REDIS_URL: 'rediss://cache.upstash.io:6379',
      C1_TEST_DATABASE_URL: 'postgres://c1_test@127.0.0.1:55432/c1',
      CORE_RUNTIME_TEST_DATABASE_URL: 'postgres://tm_core_api_fixture@db.neon.tech/c1',
      UNRELATED_URL: 'https://example.com',
    })).toEqual(['DATABASE_URL', 'REDIS_URL', 'BUSINESS_DATABASE_URL', 'CORE_RUNTIME_TEST_DATABASE_URL'])
    expect(nonLoopbackTestUrls({})).toEqual([])
    expect(nonLoopbackTestUrls({ DATABASE_URL: '' })).toEqual([])
  })

  it('does not load .env under NODE_ENV=test', () => {
    const result = loadEnvModule('GUARD_MARKER=from-dotenv\n')
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('MARKER=unset')
  })

  it('exits before connecting when a database URL is not loopback', () => {
    const result = loadEnvModule('', { DATABASE_URL: 'postgres://u:p@ep-cool-1.aws.neon.tech/db' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('DATABASE_URL')
    expect(result.stderr).not.toContain('neon.tech')
  })
})
