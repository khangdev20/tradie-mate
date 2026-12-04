import { profiles } from '../../db/schema/profiles'
import { requireTenant } from '../../utils/tenant'
import { FastifyInstance } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { EntitlementService } from '../../services/entitlement.service'
import { db } from '../../config/db'
import { groupInvitations, legacyTeamOrganisation, tradieGroups, tradieGroupMembers } from '../../db/schema/teams'
import { jobs } from '../../db/schema/jobs'
import { tradies } from '../../db/schema/tradies'
import { eq, and, sql, gt } from 'drizzle-orm'
import { AppError } from '../../utils/errors'
import crypto from 'crypto'
import twilio from 'twilio'
import { env } from '../../config/env'

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)

export async function adminRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  // ─── Group Management ──────────────────────────────────────────────────────

  /**
   * GET /api/v1/admin/group
   * Get or create the group for the authenticated tradie (owner only).
   */
  fastify.get('/group', async (request) => {
    const tradieId = request.tradie.id

    const [group] = await db
      .select()
      .from(tradieGroups)
      .where(and(eq(tradieGroups.ownerId, tradieId), legacyTeamOrganisation))
      .limit(1)

    if (!group) {
      return { success: true, data: { group: null } }
    }

    const members = await db
      .select({
        id: tradieGroupMembers.id,
        tradieId: tradieGroupMembers.tradieId,
        role: tradieGroupMembers.role,
        joinedAt: tradieGroupMembers.joinedAt,
        firstName: tradies.firstName,
        lastName: tradies.lastName,
        tradeType: tradies.tradeType,
        avatarUrl: tradies.avatarUrl,
      })
      .from(tradieGroupMembers)
      .leftJoin(tradies, eq(tradieGroupMembers.tradieId, tradies.id))
      .where(eq(tradieGroupMembers.groupId, group.id))

    return {
      success: true,
      data: { group, members },
    }
  })

  /**
   * GET /api/v1/admin/members
   * Module 3.3 — List all members in the tradie's group.
   */
  fastify.get('/members', async (request) => {
    const tradieId = request.tradie.id

    // Enforce team members entitlement
    await EntitlementService.requireEntitlement(tradieId, 'teamMembersLimit')

    // Find group by owner or membership
    const [ownerGroup] = await db
      .select()
      .from(tradieGroups)
      .where(and(eq(tradieGroups.ownerId, tradieId), legacyTeamOrganisation))
      .limit(1)

    const [memberGroup] = ownerGroup
      ? [ownerGroup]
      : await db
          .select({ id: tradieGroups.id, ownerId: tradieGroups.ownerId, name: tradieGroups.name })
          .from(tradieGroupMembers)
          .innerJoin(tradieGroups, eq(tradieGroupMembers.groupId, tradieGroups.id))
          .where(and(eq(tradieGroupMembers.tradieId, tradieId), legacyTeamOrganisation))
          .limit(1)

    if (!memberGroup?.id) {
      return { success: true, data: { members: [] } }
    }

    const members = await db
      .select({
        memberId: tradieGroupMembers.id,
        tradieId: tradieGroupMembers.tradieId,
        role: tradieGroupMembers.role,
        joinedAt: tradieGroupMembers.joinedAt,
        firstName: tradies.firstName,
        lastName: tradies.lastName,
        phone: tradies.phone,
        tradeType: tradies.tradeType,
        avatarUrl: tradies.avatarUrl,
        isActive: tradies.isActive,
      })
      .from(tradieGroupMembers)
      .leftJoin(tradies, eq(tradieGroupMembers.tradieId, tradies.id))
      .where(eq(tradieGroupMembers.groupId, memberGroup.id))

    return {
      success: true,
      data: { members },
    }
  })

  /**
   * POST /api/v1/admin/members/invite
   * Module 3.3 — Invite a tradie to the group via phone number.
   * Only the group owner or admin can invite.
   */
  fastify.post<{
    Body: { phone?: string; email?: string }
  }>('/members/invite', async (request, reply) => {
    const tradieId = request.tradie.id
    const { phone, email } = request.body

    if (!phone && !email) {
      throw new AppError('phone or email is required to invite a member.', 400, 'MISSING_CONTACT')
    }

    // Enforce team entitlement
    await EntitlementService.requireEntitlement(tradieId, 'teamMembersLimit')

    const group = await db.transaction(async (tx) => {
      // Serialize first-team creation for the owner.
      await tx.select({ id: tradies.id }).from(tradies).where(eq(tradies.id, tradieId)).for('no key update')
      const [existing] = await tx.select().from(tradieGroups)
        .where(and(eq(tradieGroups.ownerId, tradieId), legacyTeamOrganisation)).limit(1)
      if (existing) return existing

      const [created] = await tx.update(tradieGroups).set({ kind: 'business' })
        .where(and(eq(tradieGroups.ownerId, tradieId), eq(tradieGroups.kind, 'personal'), eq(tradieGroups.isActive, true)))
        .returning()
      if (!created) throw new AppError('Active personal workspace not found.', 409, 'WORKSPACE_UNAVAILABLE')
      const context = request.authProfileContext
      if (!context || context.orgId !== created.id || context.role !== 'owner') {
        throw new AppError('Activate your personal workspace to grow your team.', 403, 'PROFILE_REQUIRED')
      }
      await tx.execute(sql`select * from public.ensure_personal_org_and_owner_profile(${tradieId}::uuid)`)
      await tx.insert(tradieGroupMembers).values({
        groupId: created.id,
        tradieId,
        role: 'OWNER',
      })
      return created
    })

    // Check member limit
    const { entitlements } = await EntitlementService.getEffectiveEntitlements(tradieId)
    const limit = entitlements.teamMembersLimit

    const [currentCount] = await db
      .select({ c: sql<number>`COUNT(*)` })
      .from(tradieGroupMembers)
      .where(eq(tradieGroupMembers.groupId, group.id))

    if (Number(currentCount?.c ?? 0) >= limit) {
      throw new AppError(
        `Team member limit of ${limit} reached. Upgrade your plan to add more members.`,
        403,
        'TEAM_LIMIT_REACHED'
      )
    }

    // Generate invite token (expires 7 days)
    const token = crypto.randomBytes(32).toString('hex')
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await db.insert(groupInvitations).values({
      groupId: group.id,
      invitedBy: tradieId,
      phone: phone || null,
      email: email || null,
      status: 'PENDING',
      token,
      expiresAt,
      createdAt: new Date(),
    })

    const inviteUrl = `https://tradiemate.com.au/invite/${token}`

    // Send SMS invite (best-effort)
    if (phone) {
      try {
        const tradie = request.tradie
        await twilioClient.messages.create({
          from: env.TWILIO_FROM_NUMBER,
          to: phone,
          body: `${tradie.firstName} invited you to join their team on TradieMate. Accept here: ${inviteUrl}`,
        })
      } catch (smsErr) {
        fastify.log.warn({ smsErr, phone }, 'Failed to send invite SMS')
      }
    }

    return reply.status(201).send({
      success: true,
      data: {
        inviteToken: token,
        inviteUrl,
        expiresAt: expiresAt.toISOString(),
      },
    })
  })

  /**
   * POST /api/v1/admin/jobs/assign
   * Module 3.3 — Assign an existing job to a team member.
   */
  fastify.post<{
    Body: { jobId: string; assignToTradieId: string }
  }>('/jobs/assign', async (request) => {
    const { orgId, accountId, role } = requireTenant(request)
    if (role !== 'owner' && role !== 'manager') throw new AppError('Team manager required.', 403, 'FORBIDDEN')
    const { jobId, assignToTradieId } = request.body

    if (!jobId || !assignToTradieId) {
      throw new AppError('jobId and assignToTradieId are required.', 400, 'MISSING_FIELDS')
    }

    // Verify the requesting tradie owns the job
    const [job] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)

    if (!job) {
      throw new AppError('Job not found or you do not have permission.', 404, 'JOB_NOT_FOUND')
    }

    const [membership] = await db.select({ id: profiles.id }).from(profiles)
      .where(and(eq(profiles.orgId, orgId), eq(profiles.accountId, assignToTradieId), eq(profiles.status, 'active')))
      .limit(1)
    if (!membership) throw new AppError('Target tradie is not a member of your team.', 403, 'NOT_TEAM_MEMBER')

    // Reassign the job
    const [updated] = await db
      .update(jobs)
      .set({
        assignedProfileId: membership.id,
        updatedAt: new Date(),
      })
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .returning()

    return {
      success: true,
      data: {
        jobId: updated.id,
        assignedToTradieId: assignToTradieId,
        updatedAt: updated.updatedAt,
      },
    }
  })

  /**
   * POST /api/v1/admin/group/accept-invite
   * Accept a group invitation using a token.
   */
  fastify.post<{
    Body: { token: string }
  }>('/group/accept-invite', async (request) => {
    const tradieId = request.tradie.id
    const { token } = request.body

    if (!token) {
      throw new AppError('Invite token is required.', 400, 'MISSING_TOKEN')
    }

    const result = await db.transaction(async (tx) => {
      const [invite] = await tx.select({ id: groupInvitations.id, groupId: groupInvitations.groupId })
        .from(groupInvitations)
        .innerJoin(tradieGroups, eq(groupInvitations.groupId, tradieGroups.id))
        .where(and(eq(groupInvitations.token, token), eq(groupInvitations.status, 'PENDING'), legacyTeamOrganisation))
        .for('update', { of: groupInvitations })
      if (!invite) return 'missing'

      const [claimed] = await tx.update(groupInvitations).set({ status: 'ACCEPTED' })
        .where(and(eq(groupInvitations.id, invite.id), gt(groupInvitations.expiresAt, sql`clock_timestamp()`)))
        .returning({ id: groupInvitations.id })
      if (!claimed) {
        await tx.update(groupInvitations).set({ status: 'EXPIRED' }).where(eq(groupInvitations.id, invite.id))
        return 'expired'
      }

      await tx.insert(tradieGroupMembers).values({
        groupId: invite.groupId,
        tradieId,
        role: 'MEMBER',
      }).onConflictDoNothing()
      return 'accepted'
    })

    if (result === 'missing') {
      throw new AppError('Invite not found or already used.', 404, 'INVITE_NOT_FOUND')
    }
    if (result === 'expired') {
      throw new AppError('This invite has expired.', 410, 'INVITE_EXPIRED')
    }

    return {
      success: true,
      data: { message: 'You have joined the team.' },
    }
  })
}
