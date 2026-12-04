/**
 * Test database guard (ADR-0042, step B0).
 *
 * Under NODE_ENV=test a service must not read `.env` and must refuse to start
 * when any database or Redis URL points away from this machine, so a plain
 * `npm test` can never reach a shared or production database.
 */

/** Every variable that names a database or Redis server in Core, Business or their tests. */
export const TEST_GUARDED_URL_VARS = [
  'DATABASE_URL',
  'DIRECT_DATABASE_URL',
  'REDIS_URL',
  'BUSINESS_DATABASE_URL',
  'BUSINESS_DIRECT_DATABASE_URL',
  'BUSINESS_REDIS_URL',
  'C1_TEST_DATABASE_URL',
  'CORE_RUNTIME_TEST_DATABASE_URL',
  'CORE_WORKER_TEST_DATABASE_URL',
  'CORE_DISPATCH_TEST_DATABASE_URL',
  'TEST_DATABASE_URL',
  'BUSINESS_OWNER_TEST_DATABASE_URL',
  'BUSINESS_RUNTIME_TEST_DATABASE_URL',
  'BUSINESS_WORKER_TEST_DATABASE_URL',
  'BUSINESS_TEST_REDIS_URL',
] as const

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export function isLoopbackUrl(value: string): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(value).hostname.toLowerCase())
  } catch {
    return false
  }
}

/** Names (never values) of the guarded variables that are set and not loopback. */
export function nonLoopbackTestUrls(env: Record<string, string | undefined>): string[] {
  return TEST_GUARDED_URL_VARS.filter((name) => {
    const value = env[name]
    return Boolean(value) && !isLoopbackUrl(value as string)
  })
}

/**
 * Call at the top of a service's env module before anything reads the environment.
 * Outside tests it runs `loadDotenv`; under NODE_ENV=test it skips it and exits the
 * process when a guarded URL is not loopback.
 */
export function loadServiceEnv(loadDotenv: () => void): void {
  if (process.env.NODE_ENV !== 'test') {
    loadDotenv()
    return
  }
  assertLoopbackTestEnv()
}

/** Exits with code 1 when a guarded URL is not loopback. Used by env modules and vitest setup files. */
export function assertLoopbackTestEnv(env: Record<string, string | undefined> = process.env): void {
  const offending = nonLoopbackTestUrls(env)
  if (offending.length === 0) return
  console.error(
    `Test database guard: ${offending.join(', ')} must point at localhost, 127.0.0.1 or ::1 under NODE_ENV=test. ` +
      'Run tests in an empty environment against a disposable local database.',
  )
  process.exit(1)
}
