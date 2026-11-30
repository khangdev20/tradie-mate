import { and, eq, gt, isNull, sql } from 'drizzle-orm'
import { db, type DB } from '../config/db'
import { session } from '../db/schema/better-auth'
import { profiles } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'

type Transaction = Parameters<Parameters<DB['transaction']>[0]>[0]
type SessionProof = { id: string; userId: string }
type Role = typeof profiles.$inferSelect.role
export type ActiveProfile = { id: string; orgId: string; orgName: string; role: Role }

const profileFields = {
  id: profiles.id,
  orgId: profiles.orgId,
  orgName: organisations.name,
  role: profiles.role,
}

type ProfileErrorCode = 'UNAUTHORIZED' | 'ACCOUNT_INACTIVE' | 'PROFILE_NOT_FOUND' | 'PROFILE_ENDED' | 'AUTH_UNAVAILABLE'
export class SessionProfileError extends Error {
  constructor(
    readonly status: number,
    readonly code: ProfileErrorCode,
    message: string,
    readonly reason: string = code,
    readonly context?: { accountId: string; profileId: string },
  ) {
    super(message)
  }
}

const ended = (reason?: string, context?: SessionProfileError['context']) =>
  new SessionProfileError(403, 'PROFILE_ENDED', 'Profile access ended', reason, context)
const unauthorized = () => new SessionProfileError(401, 'UNAUTHORIZED', 'Invalid or expired token')

const liveSession = ({ id, userId }: SessionProof) =>
  and(eq(session.id, id), eq(session.userId, userId), gt(session.expiresAt, sql`statement_timestamp()`))

function knownRole(role: Role | null): role is Role {
  return role === 'owner' || role === 'manager' || role === 'tradie'
}

async function lockOwnedProfile(tx: Transaction, accountId: string, profileId: string): Promise<ActiveProfile> {
  const [target] = await tx.select({ orgId: profiles.orgId }).from(profiles)
    .where(and(eq(profiles.id, profileId), eq(profiles.accountId, accountId)))
  const missing = () => new SessionProfileError(404, 'PROFILE_NOT_FOUND', 'Profile not found')
  if (!target) throw missing()

  // Legacy membership changes can also lock the organisation before updating a profile.
  const [org] = await tx.select({ name: organisations.name, isActive: organisations.isActive })
    .from(organisations).where(eq(organisations.id, target.orgId)).for('share')
  const [profile] = await tx.select({ role: profiles.role, status: profiles.status })
    .from(profiles)
    .where(and(eq(profiles.id, profileId), eq(profiles.accountId, accountId), eq(profiles.orgId, target.orgId)))
    .for('share')
  if (!profile) throw missing()
  if (!org?.isActive || profile.status !== 'active' || !knownRole(profile.role)) throw ended()
  return { id: profileId, orgId: target.orgId, orgName: org.name, role: profile.role }
}

export async function resolveSessionProfile(proof: SessionProof, accountId: string) {
  let changed = false
  for (let attempt = 0; attempt < 3; attempt++) {
    const [current] = await db.select({
      pointer: session.activeProfileId,
      expiresAt: session.expiresAt,
      profileId: profiles.id,
      orgId: profiles.orgId,
      orgName: organisations.name,
      role: profiles.role,
      accountId: profiles.accountId,
      status: profiles.status,
      orgActive: organisations.isActive,
    }).from(session)
      .leftJoin(profiles, eq(profiles.id, session.activeProfileId))
      .leftJoin(organisations, eq(organisations.id, profiles.orgId))
      .where(liveSession(proof))
    if (!current) throw unauthorized()
    const { profileId, orgId, orgName, role } = current
    if (profileId && (current.accountId !== accountId || !knownRole(role))) {
      throw ended('INVALID_PROFILE_POINTER', { accountId, profileId })
    }
    if (profileId && orgId && orgName !== null && knownRole(role) && current.status === 'active' && current.orgActive) {
      return { activeProfile: { id: profileId, orgId, orgName, role }, expiresAt: current.expiresAt, changed }
    }

    const fallback = await db.transaction(async (tx) => {
      const [personal] = await tx.select({ id: profiles.id }).from(organisations)
        .innerJoin(profiles, eq(profiles.orgId, organisations.id))
        .where(and(eq(organisations.ownerId, accountId), eq(organisations.kind, 'personal'),
          eq(profiles.accountId, accountId), eq(profiles.role, 'owner')))
      if (!personal) throw ended('PERSONAL_PROFILE_MISSING')
      const activeProfile = await lockOwnedProfile(tx, accountId, personal.id).catch((error: unknown) => {
        if (error instanceof SessionProfileError) throw ended('PERSONAL_PROFILE_INELIGIBLE')
        throw error
      })
      const [updated] = await tx.update(session).set({ activeProfileId: activeProfile.id })
        .where(and(liveSession(proof), current.pointer === null
          ? isNull(session.activeProfileId) : eq(session.activeProfileId, current.pointer)))
        .returning({ expiresAt: session.expiresAt })
      return updated && { activeProfile, expiresAt: updated.expiresAt, changed: true }
    })
    if (fallback) return fallback
    // A concurrent switch or fallback won. Read its result before granting access.
    changed = true
  }
  throw new SessionProfileError(503, 'AUTH_UNAVAILABLE', 'Profile context is changing. Try again.')
}

export function listSessionProfiles(accountId: string) {
  return db.select(profileFields).from(profiles)
    .innerJoin(organisations, eq(organisations.id, profiles.orgId))
    .where(and(eq(profiles.accountId, accountId), eq(profiles.status, 'active'), eq(organisations.isActive, true)))
    .orderBy(organisations.name, profiles.id)
}

export function switchSessionProfile(proof: SessionProof, accountId: string, profileId: string) {
  return db.transaction(async (tx) => {
    const [account] = await tx.select({ isActive: tradies.isActive }).from(tradies)
      .where(and(eq(tradies.id, accountId), eq(tradies.authUserId, proof.userId))).for('update')
    if (!account?.isActive) throw new SessionProfileError(403, 'ACCOUNT_INACTIVE', 'Account inactive')
    const activeProfile = await lockOwnedProfile(tx, accountId, profileId)
    const [current] = await tx.select({ pointer: session.activeProfileId }).from(session)
      .where(liveSession(proof)).for('update')
    if (!current) throw unauthorized()
    if (current.pointer && current.pointer !== profileId) {
      const [previous] = await tx.select({ accountId: profiles.accountId, role: profiles.role })
        .from(profiles).where(eq(profiles.id, current.pointer))
      if (previous && (previous.accountId !== accountId || !knownRole(previous.role))) {
        throw ended('INVALID_PROFILE_POINTER', { accountId, profileId: current.pointer })
      }
    }
    // Retrying the selected profile still saves the explicit preference for future sessions.
    if (current.pointer !== profileId) {
      const [updated] = await tx.update(session).set({ activeProfileId: profileId })
        .where(liveSession(proof)).returning({ id: session.id })
      if (!updated) throw unauthorized()
    }
    await tx.update(tradies).set({ lastActiveProfileId: profileId }).where(eq(tradies.id, accountId))
    return activeProfile
  })
}
