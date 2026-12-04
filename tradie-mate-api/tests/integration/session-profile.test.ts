import { randomInt, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const sendOtpSms = vi.hoisted(() => vi.fn())
vi.mock('../../src/services/sms.service', () => ({ sendOtpSms }))
vi.mock('../../src/utils/redis', () => ({ redis: { status: 'ready', eval: async () => 0, del: async () => 0 } }))

const url = process.env.C1_TEST_DATABASE_URL

function signedToken(cookie: string) {
  return cookie.match(/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/)?.[1] ?? ''
}

describe.skipIf(!url)('Step 2 session profile integration', () => {
  let app: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let env: typeof import('../../src/config/env').env
  let origin: string
  const password = 'LocalProfileFixturePassword!'
  const serviceToken = 'session-profile-test-service-token'
  const nextToken = 'session-profile-test-rotation-token'
  let writes = 0

  beforeAll(async () => {
    const target = new URL(url!)
    if (target.hostname !== '127.0.0.1' || target.username !== 'c1_test' || process.env.DATABASE_URL !== url) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(url!)
    const { buildApp } = await import('../../src/app')
    const { requireAuth } = await import('../../src/middleware/auth.middleware')
    const { authWebOrigins } = await import('../../src/config/auth')
    env = (await import('../../src/config/env')).env
    env.INTERNAL_SERVICE_TOKEN = serviceToken
    env.INTERNAL_SERVICE_TOKEN_NEXT = nextToken
    env.AUTH_REQUIRE_PROFILE = '1'
    origin = authWebOrigins[0]
    app = await buildApp()
    app.post('/fixture/profile-write', { preHandler: requireAuth }, async (request) => ({
      writes: ++writes,
      context: request.authProfileContext,
    }))
  })

  afterAll(async () => {
    await app?.close()
    await sql?.end()
  })

  const bearer = (token: string) => ({ authorization: `Bearer ${token}` })
  const resolve = (credential: string, kind = 'bearer', token = serviceToken, cookie?: string) =>
    app.inject({ method: 'POST', url: '/internal/sessions/resolve',
      headers: { ...bearer(token), ...(cookie && { cookie }) }, payload: { kind, credential } })
  const me = (token: string) => app.inject({ url: '/auth/me', headers: bearer(token) })
  const switchTo = (token: string, profileId: string) => app.inject({
    method: 'POST', url: '/auth/profile', headers: bearer(token), payload: { profileId },
  })
  async function signIn(email: string) {
    const result = await app.inject({ method: 'POST', url: '/auth/email/login', payload: { email, password } })
    expect(result.statusCode).toBe(200)
    return result.json().data.access_token as string
  }
  async function signup() {
    const email = `${randomUUID()}@example.test`
    const response = await app.inject({
      method: 'POST', url: '/api/auth/sign-up/email', headers: { origin },
      payload: { email, password, name: 'Profile Fixture' },
    })
    expect(response.statusCode).toBe(200)
    const { user } = response.json().data
    const tokens = response.headers['set-cookie']
    const cookie = (Array.isArray(tokens) ? tokens : [tokens]).filter(Boolean).map((value) => value!.split(';')[0]).join('; ')
    expect(response.headers['set-auth-token']).toBeUndefined()
    const token = signedToken(cookie)
    expect(token).toBeTruthy()
    const [stored] = await sql`
      SELECT t.id AS account_id, s.id AS session_id, s.active_profile_id, s.expires_at, o.id AS org_id
      FROM tradies t JOIN "session" s ON s.user_id = t.auth_user_id::text
      JOIN organisations o ON o.owner_id = t.id AND o.kind = 'personal'
      WHERE t.auth_user_id = ${user.id}`
    expect(stored.active_profile_id).toBeTruthy()
    return { email, userId: user.id, accountId: stored.account_id as string, sessionId: stored.session_id as string,
      orgId: stored.org_id as string, profileId: stored.active_profile_id as string, expiresAt: stored.expires_at as Date, token, cookie }
  }

  it('resolves both credential types without renewal and checks rotation, allowlist and credential precedence', async () => {
    const actor = await signup()
    const expected = { accountId: actor.accountId, orgId: actor.orgId, profileId: actor.profileId,
      role: 'owner', expiresAt: actor.expiresAt.toISOString() }
    await sql`UPDATE "session" SET expires_at = now() + interval '1 day' WHERE id = ${actor.sessionId}`
    const [stored] = await sql`SELECT expires_at FROM "session" WHERE id = ${actor.sessionId}`
    expected.expiresAt = stored.expires_at.toISOString()
    for (const result of [await resolve(actor.token), await resolve(actor.cookie, 'cookie', nextToken)]) {
      expect(result.statusCode).toBe(200)
      expect(result.headers['cache-control']).toBe('no-store')
      expect(result.headers['set-cookie']).toBeUndefined()
      expect(result.json()).toEqual({ success: true, data: expected })
    }
    expect((await resolve('invalid', 'bearer', serviceToken, actor.cookie)).statusCode).toBe(401)
    expect((await resolve(actor.token, 'bearer', 'invalid')).statusCode).toBe(401)
    const entitlements = await app.inject({ url: `/internal/orgs/${actor.orgId}/entitlements`, headers: bearer(nextToken) })
    expect(entitlements.statusCode).toBe(200)
    expect((await app.inject({ url: '/auth/me', headers: { ...bearer('invalid'), cookie: actor.cookie } })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/auth/profile', headers: { cookie: actor.cookie, origin: 'https://untrusted.example' },
      payload: { profileId: actor.profileId } })).statusCode).toBe(403)
    env.INTERNAL_IP_ALLOWLIST = '192.0.2.1'
    try {
      expect((await resolve(actor.token)).json().error.code).toBe('IP_NOT_ALLOWED')
    } finally {
      env.INTERNAL_IP_ALLOWLIST = undefined
    }
    await sql`UPDATE "session" SET expires_at = now() - interval '1 day' WHERE id = ${actor.sessionId}`
    expect((await resolve(actor.token)).statusCode).toBe(401)
  })

  it('keeps session selections independent, saves the preference, and rejects a write during fallback', async () => {
    const actor = await signup()
    const other = await signup()
    const second = await signIn(actor.email)
    const [team] = await sql`INSERT INTO organisations (owner_id, name, kind) VALUES (${other.accountId}, 'Fixture crew', 'business') RETURNING id`
    await sql`INSERT INTO tradie_group_members (group_id, tradie_id, role) VALUES (${team.id}, ${actor.accountId}, 'ADMIN')`
    const [shared] = await sql`SELECT id FROM profiles WHERE org_id = ${team.id} AND account_id = ${actor.accountId}`

    const rejected = await app.inject({ method: 'POST', url: '/api/auth/update-session', headers: bearer(actor.token),
      payload: { activeProfileId: shared.id } })
    expect(rejected.statusCode).toBe(400)
    expect((await switchTo(actor.token, other.profileId)).json().code).toBe('PROFILE_NOT_FOUND')
    expect((await switchTo(actor.token, shared.id)).json().data.activeProfile.role).toBe('manager')
    expect((await me(second)).json().data.activeProfile.id).toBe(actor.profileId)
    await sql`DELETE FROM "session" WHERE user_id = ${actor.userId}`
    const returning = await signIn(actor.email)
    expect((await me(returning)).json().data.activeProfile.id).toBe(shared.id)
    const switches = await Promise.all([switchTo(returning, shared.id), switchTo(returning, actor.profileId)])
    expect(switches.map((result) => result.statusCode)).toEqual([200, 200])
    const [state] = await sql`SELECT s.active_profile_id, t.last_active_profile_id
      FROM "session" s JOIN tradies t ON t.auth_user_id::text = s.user_id WHERE t.id = ${actor.accountId}`
    expect(state.active_profile_id).toBe(state.last_active_profile_id)
    await switchTo(returning, shared.id)
    await sql`UPDATE organisations SET is_active = false WHERE id = ${team.id}`
    const write = await app.inject({ method: 'POST', url: '/fixture/profile-write', headers: bearer(returning) })
    expect(write.statusCode).toBe(409)
    expect(write.headers['x-profile-changed']).toBe('1')
    expect(write.json().code).toBe('PROFILE_ENDED')
    expect(writes).toBe(0)
    expect((await me(returning)).json().data.activeProfile.id).toBe(actor.profileId)
    const retry = await app.inject({ method: 'POST', url: '/fixture/profile-write', headers: bearer(returning) })
    expect(retry.json().data.context).toEqual({ accountId: actor.accountId, profileId: actor.profileId, orgId: actor.orgId, role: 'owner' })
    expect((await switchTo(returning, shared.id)).statusCode).toBe(403)

    await sql`UPDATE "session" SET active_profile_id = ${other.profileId} WHERE user_id = ${actor.userId}`
    expect((await resolve(returning)).json().error.code).toBe('PROFILE_ENDED')
    await sql`UPDATE "session" SET active_profile_id = NULL WHERE user_id = ${actor.userId}`
    await sql`UPDATE profiles SET status = 'removed' WHERE id = ${actor.profileId}`
    expect((await resolve(returning)).json().error.code).toBe('PROFILE_ENDED')
    await sql`UPDATE tradies SET is_active = false WHERE id = ${actor.accountId}`
    expect((await resolve(returning)).json().error.code).toBe('ACCOUNT_INACTIVE')
  })

  it('leaves a concurrently selected profile in place when a legacy null pointer triggers fallback', async () => {
    const actor = await signup()
    const other = await signup()
    const [team] = await sql`INSERT INTO organisations (owner_id, name, kind) VALUES (${other.accountId}, 'Concurrent crew', 'business') RETURNING id`
    await sql`INSERT INTO tradie_group_members (group_id, tradie_id, role) VALUES (${team.id}, ${actor.accountId}, 'ADMIN')`
    const [shared] = await sql`SELECT id FROM profiles WHERE org_id = ${team.id} AND account_id = ${actor.accountId}`
    await sql`UPDATE "session" SET active_profile_id = NULL WHERE id = ${actor.sessionId}`
    let locked!: () => void
    let unlock!: () => void
    const sessionLocked = new Promise<void>((ready) => { locked = ready })
    const allowCommit = new Promise<void>((ready) => { unlock = ready })
    const switchTransaction = sql.begin(async (tx) => {
      await tx`SELECT id FROM "session" WHERE id = ${actor.sessionId} FOR UPDATE`
      locked()
      await allowCommit
      await tx`UPDATE "session" SET active_profile_id = ${shared.id} WHERE id = ${actor.sessionId}`
    })
    await Promise.race([switchTransaction, sessionLocked])
    const resolving = resolve(actor.token)
    try {
      await vi.waitFor(async () => {
        const [result] = await sql`SELECT EXISTS (SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND query LIKE 'update "session" set "active_profile_id" =%') AS waiting`
        expect(result.waiting).toBe(true)
      })
    } finally {
      unlock()
      await switchTransaction
    }
    const result = await resolving
    expect(result.headers['x-profile-changed']).toBe('1')
    expect(result.json().data.profileId).toBe(shared.id)
    expect((await me(actor.token)).json().data.activeProfile.id).toBe(shared.id)
    const [selection] = await Promise.all([
      switchTo(actor.token, shared.id),
      sql`DELETE FROM tradie_group_members WHERE group_id = ${team.id} AND tradie_id = ${actor.accountId}`,
    ])
    expect([200, 403]).toContain(selection.statusCode)
    const afterRemoval = await resolve(actor.token)
    expect(afterRemoval.headers['x-profile-changed']).toBe('1')
    expect(afterRemoval.json().data.profileId).toBe(actor.profileId)
  })

  it('provisions phone identities through direct and mobile OTP routes', async () => {
    for (const direct of [true, false]) {
      const phone = `+614${randomInt(10000000, 99999999)}`
      const headers = { origin }
      const sent = await app.inject({ method: 'POST', headers,
        url: direct ? '/api/auth/phone-number/send-otp' : '/auth/otp/send',
        payload: direct ? { phoneNumber: phone } : { phone } })
      expect(sent.statusCode).toBe(200)
      const [, code] = sendOtpSms.mock.lastCall!
      const verified = await app.inject({ method: 'POST', headers,
        url: direct ? '/api/auth/phone-number/verify' : '/auth/otp/verify',
        payload: direct ? { phoneNumber: phone, code } : { phone, otp: code } })
      expect(verified.statusCode).toBe(200)
      const cookies = verified.headers['set-cookie']
      const cookie = (Array.isArray(cookies) ? cookies : [cookies]).filter(Boolean).map((value) => value!.split(';')[0]).join('; ')
      const token = direct ? signedToken(cookie) : verified.json().data.access_token
      const context = await resolve(token)
      expect(context.statusCode).toBe(200)
      expect(context.json().data.role).toBe('owner')
      const [account] = await sql`SELECT email, first_name, phone, onboarding_status FROM tradies WHERE id = ${context.json().data.accountId}`
      expect(account).toMatchObject({ email: null, first_name: 'New', phone, onboarding_status: 'PHONE_VERIFIED' })
    }
  })

  it('lets a legacy auth identity with no Core account reach onboarding recovery only', async () => {
    const actor = await signup()
    await sql.begin(async (tx) => {
      await tx`DELETE FROM profiles WHERE id = ${actor.profileId}`
      await tx`DELETE FROM organisations WHERE id = ${actor.orgId}`
      await tx`DELETE FROM tradies WHERE id = ${actor.accountId}`
    })
    const response = await app.inject({
      method: 'POST', url: '/auth/email/login', payload: { email: actor.email, password },
    })
    expect(response.statusCode).toBe(200)
    const recovery = response.json().data
    expect(recovery).toMatchObject({ tradie_id: null, is_new_user: true })
    const onboarding = await app.inject({ url: '/onboarding/status', headers: bearer(recovery.access_token) })
    expect(onboarding.statusCode).toBe(200)
    expect(onboarding.json().data.can_access_app).toBe(false)
    expect((await resolve(recovery.access_token)).statusCode).toBe(403)
  })

  it('rolls back auth-user insertion when C1 provisioning fails', async () => {
    const id = randomUUID()
    // Force an error in the profile insert after the auth user and personal org were inserted.
    const failure = sql.begin(async (tx) => {
      await tx`ALTER TABLE profiles ADD CONSTRAINT fixture_rollback CHECK (false) NOT VALID`
      await tx`INSERT INTO "user" (id, email, name) VALUES (${id}, ${`${id}@example.test`}, 'Rollback Fixture')`
    })
    await expect(failure).rejects.toMatchObject({ code: '23514' })
    expect(await sql`SELECT id FROM "user" WHERE id = ${id}`).toEqual([])
    expect(await sql`SELECT id FROM tradies WHERE auth_user_id = ${id}`).toEqual([])
    expect(await sql`SELECT id FROM organisations WHERE name = 'Rollback Fixture'`).toEqual([])
  })
})
