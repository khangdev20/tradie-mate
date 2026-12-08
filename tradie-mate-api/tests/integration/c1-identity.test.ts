import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const testUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!testUrl)('C1 identity backfill database integration', () => {
  let app: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let outbox: typeof import('../../src/services/outbox.service').OutboxService
  /** Accounts and emails created by this suite — cleanup is scoped to these only. */
  const fixtureAccountIds: string[] = []
  const fixtureEmails: string[] = []

  beforeAll(async () => {
    const url = new URL(testUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== testUrl) {
      throw new Error('Use a disposable loopback database with role c1_test for this suite.')
    }
    sql = postgres(testUrl!, { max: 5 })
    const { buildApp } = await import('../../src/app')
    const { EntitlementService } = await import('../../src/services/entitlement.service')
    const outboxModule = await import('../../src/services/outbox.service')
    outbox = outboxModule.OutboxService
    const requireEntitlement = vi.spyOn(EntitlementService, 'requireEntitlement').mockResolvedValue(undefined)
    const effectiveEntitlements = vi.spyOn(EntitlementService, 'getEffectiveEntitlements')
      .mockResolvedValue({ entitlements: { teamMembersLimit: 10 } } as Awaited<ReturnType<typeof EntitlementService.getEffectiveEntitlements>>)
    // Keep the app on the real database and replace only billing checks.
    app = await buildApp()
    app.addHook('onClose', async () => {
      requireEntitlement.mockRestore()
      effectiveEntitlements.mockRestore()
    })
  })

  async function cleanupFixtures() {
    if (!fixtureAccountIds.length && !fixtureEmails.length) return
    const ids = fixtureAccountIds
    const emails = fixtureEmails
    // Scoped deletes only — never truncate or delete by open-ended predicates.
    await sql`DELETE FROM jobs WHERE tradie_id = ANY(${ids}) OR org_id IN (SELECT id FROM organisations WHERE owner_id = ANY(${ids}))`
    await sql`DELETE FROM group_invitations WHERE invited_by = ANY(${ids}) OR group_id IN (SELECT id FROM organisations WHERE owner_id = ANY(${ids})) OR email = ANY(${emails})`
    await sql`DELETE FROM tradie_group_members WHERE tradie_id = ANY(${ids}) OR group_id IN (SELECT id FROM organisations WHERE owner_id = ANY(${ids}))`
    await sql`DELETE FROM profiles WHERE account_id = ANY(${ids}) OR org_id IN (SELECT id FROM organisations WHERE owner_id = ANY(${ids}))`
    await sql`DELETE FROM organisations WHERE owner_id = ANY(${ids})`
    await sql`DELETE FROM "session" WHERE user_id IN (SELECT auth_user_id::text FROM tradies WHERE id = ANY(${ids}))`
    await sql`DELETE FROM account WHERE user_id IN (SELECT auth_user_id::text FROM tradies WHERE id = ANY(${ids}))`
    await sql`DELETE FROM "user" WHERE email = ANY(${emails}) OR id IN (SELECT auth_user_id::text FROM tradies WHERE id = ANY(${ids}) AND auth_user_id IS NOT NULL)`
    await sql`DELETE FROM tradies WHERE id = ANY(${ids}) OR email = ANY(${emails})`
  }

  afterAll(async () => {
    try {
      await cleanupFixtures()
      if (fixtureAccountIds.length || fixtureEmails.length) {
        const [{ accounts }] = await sql`SELECT count(*)::int AS accounts FROM tradies WHERE id = ANY(${fixtureAccountIds}) OR email = ANY(${fixtureEmails})`
        const [{ orgs }] = await sql`SELECT count(*)::int AS orgs FROM organisations WHERE owner_id = ANY(${fixtureAccountIds})`
        const [{ profilesLeft }] = await sql`SELECT count(*)::int AS profiles_left FROM profiles WHERE account_id = ANY(${fixtureAccountIds})`
        if (accounts || orgs || profilesLeft) {
          throw new Error(`C1 fixture cleanup left rows: tradies=${accounts} orgs=${orgs} profiles=${profilesLeft}`)
        }
      }
    } finally {
      await app?.close()
      await sql?.end()
    }
  })

  async function signup(label: string) {
    const email = `${randomUUID()}@example.test`
    fixtureEmails.push(email)
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email,
        password: 'LocalFixturePassword!',
        first_name: label,
        last_name: 'Fixture',
        trade_type: 'OTHER',
      },
    })
    expect(response.statusCode).toBe(201)
    const result = response.json().data
    fixtureAccountIds.push(result.tradie_id as string)
    return { id: result.tradie_id as string, headers: { authorization: `Bearer ${result.access_token}` } }
  }

  it('provisions exactly one personal owner profile and preserves legacy routing', async () => {
    const owner = await signup('Owner')
    const [personal] = await sql`
      SELECT o.id, p.id AS profile_id FROM organisations AS o
      JOIN profiles AS p ON p.org_id = o.id AND p.account_id = o.owner_id
      WHERE o.owner_id = ${owner.id} AND o.kind = 'personal' AND p.role = 'owner' AND p.status = 'active'
    `
    expect(personal?.profile_id).toBeTruthy()
    const attempts = await Promise.all([
      sql`SELECT * FROM ensure_personal_org_and_owner_profile(${owner.id})`,
      sql`SELECT * FROM ensure_personal_org_and_owner_profile(${owner.id})`,
    ])
    for (const rows of attempts) expect(rows[0]).toMatchObject({ org_id: personal.id, profile_id: personal.profile_id })
    await expect(outbox.findOwnedOrgId(owner.id)).resolves.toBeNull()
    const groupBefore = await app.inject({ method: 'GET', url: '/admin/group', headers: owner.headers })
    expect(groupBefore.json().data.group).toBeNull()

    const [legacy] = await sql`INSERT INTO organisations (owner_id, name) VALUES (${owner.id}, 'Legacy crew') RETURNING id`
    const group = await app.inject({ method: 'GET', url: '/admin/group', headers: owner.headers })
    expect(group.json().data.group.id).toBe(legacy.id)
    await expect(outbox.findOwnedOrgId(owner.id)).resolves.toBe(legacy.id)
    expect(await outbox.resolveOrgEntitlements(legacy.id)).toMatchObject({ orgId: legacy.id })
  })

  it('lets concurrent callers claim a legacy invite once and keeps assignments on the legacy team', async () => {
    const owner = await signup('Team owner')
    const invitees = await Promise.all([signup('First invitee'), signup('Second invitee')])
    const inviteEmail = `${randomUUID()}@example.test`
    fixtureEmails.push(inviteEmail)
    const created = await app.inject({
      method: 'POST', url: '/admin/members/invite', headers: owner.headers,
      payload: { email: inviteEmail },
    })
    expect(created.statusCode).toBe(201)
    const { inviteToken } = created.json().data
    const [team] = await sql`SELECT id FROM organisations WHERE owner_id = ${owner.id} AND kind = 'business'`
    const responses = await Promise.all(invitees.map(({ headers }) => app.inject({
      method: 'POST', url: '/admin/group/accept-invite', headers, payload: { token: inviteToken },
    })))
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 404])
    const joined = invitees[responses.findIndex((response) => response.statusCode === 200)]
    const members = await sql`SELECT account_id, role FROM profiles WHERE org_id = ${team.id} ORDER BY role`
    expect(members).toEqual([
      { account_id: owner.id, role: 'owner' },
      { account_id: joined.id, role: 'tradie' },
    ])
    const roster = await app.inject({ method: 'GET', url: '/admin/members', headers: joined.headers })
    expect(roster.json().data.members.map((member: { tradieId: string }) => member.tradieId)).toContain(owner.id)

    const [job] = await sql`INSERT INTO jobs (tradie_id, org_id, title) VALUES (${owner.id}, ${team.id}, 'Fixture job') RETURNING id`
    const assigned = await app.inject({
      method: 'POST', url: '/admin/jobs/assign', headers: owner.headers,
      payload: { jobId: job.id, assignToTradieId: joined.id },
    })
    expect(assigned.json().data.assignedToTradieId).toBe(joined.id)
  })

  it('mirrors role changes and keeps a stale scan from restoring a removed profile', async () => {
    const [owner, member] = await Promise.all([signup('Owner'), signup('Member')])
    const [team] = await sql`INSERT INTO organisations (owner_id, name, kind) VALUES (${owner.id}, 'Legacy', 'business') RETURNING id`
    await sql`INSERT INTO tradie_group_members (group_id, tradie_id, role) VALUES (${team.id}, ${member.id}, 'MEMBER')`
    await sql`UPDATE tradie_group_members SET role = 'ADMIN' WHERE group_id = ${team.id} AND tradie_id = ${member.id}`
    const [active] = await sql`SELECT id, role FROM profiles WHERE org_id = ${team.id} AND account_id = ${member.id}`
    expect(active.role).toBe('manager')

    let removed!: () => void
    let release!: () => void
    const afterDelete = new Promise<void>((resolve) => { removed = resolve })
    const allowCommit = new Promise<void>((resolve) => { release = resolve })
    const deletion = sql.begin(async (tx) => {
      await tx`DELETE FROM tradie_group_members WHERE group_id = ${team.id} AND tradie_id = ${member.id}`
      removed()
      await allowCommit
    })
    await Promise.race([deletion, afterDelete])
    const staleScan = sql`SELECT c1_sync_legacy_profile(${team.id}, ${member.id}, false, false)`.execute()
    release()
    await Promise.all([deletion, staleScan])
    const [ended] = await sql`SELECT id, status, removed_at FROM profiles WHERE org_id = ${team.id} AND account_id = ${member.id}`
    expect(ended).toMatchObject({ id: active.id, status: 'removed', removed_at: expect.any(Date) })

    await sql`INSERT INTO tradie_group_members (group_id, tradie_id, role) VALUES (${team.id}, ${member.id}, 'MEMBER')`
    const [rejoined] = await sql`SELECT id, role, status, removed_at FROM profiles WHERE org_id = ${team.id} AND account_id = ${member.id}`
    expect(rejoined).toEqual({ id: active.id, role: 'tradie', status: 'active', removed_at: null })
  })
})
