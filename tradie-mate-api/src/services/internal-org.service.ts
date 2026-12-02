import { and, eq } from 'drizzle-orm'
import { db } from '../config/db'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'

export type ResolvedOrg = {
  orgId: string
  ownerId: string
  name: string
  timezone: string
  isActive: boolean
}

export class InternalOrgService {
  static async requireActiveOrg(orgId: string): Promise<ResolvedOrg> {
    const [org] = await db
      .select({
        orgId: organisations.id,
        ownerId: organisations.ownerId,
        name: organisations.name,
        timezone: organisations.timezone,
        isActive: organisations.isActive,
      })
      .from(organisations)
      .where(eq(organisations.id, orgId))
      .limit(1)

    if (!org) {
      throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    }
    if (!org.isActive) {
      throw new AppError('Organisation is inactive.', 404, 'ORG_NOT_FOUND')
    }

    return {
      orgId: org.orgId,
      ownerId: org.ownerId,
      name: org.name,
      timezone: org.timezone ?? 'Australia/Brisbane',
      isActive: org.isActive,
    }
  }

  /** Ensure a customer/job row belongs to this org (org_id match, or owner tradie fallback). */
  static orgFilter(orgId: string, ownerId: string) {
    return { orgId, ownerId }
  }
}

export async function requireOrgOwnedRow<T extends { orgId?: string | null; tradieId?: string | null }>(
  row: T | undefined,
  org: ResolvedOrg,
  notFoundCode: string,
): Promise<T> {
  if (!row) throw new AppError('Not found.', 404, notFoundCode)
  if (row.orgId && row.orgId !== org.orgId) {
    throw new AppError('Not found.', 404, notFoundCode)
  }
  if (!row.orgId && row.tradieId && row.tradieId !== org.ownerId) {
    throw new AppError('Not found.', 404, notFoundCode)
  }
  return row
}

export { and, eq }
