import { and, eq, sql } from 'drizzle-orm'
import { requestTenantScope } from '@tradiemate/contracts/tenant-db'
import { storefrontSnapshot } from '@tradiemate/contracts'
import { db } from '../config/db'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { OutboxService } from './outbox.service'
import { AppError } from '../utils/errors'

export async function getStorefrontStatus(orgId: string): Promise<{ active: boolean; publicationEpoch: number }> {
  const [org] = await db.select({ publicationEpoch: organisations.storefrontEpoch }).from(organisations)
    .innerJoin(tradies, eq(tradies.id, organisations.ownerId))
    .where(and(eq(organisations.id, orgId), eq(organisations.isActive, true), eq(tradies.isActive, true))).limit(1)
  return { active: !!org, publicationEpoch: org?.publicationEpoch ?? 0 }
}

export async function getStorefrontSnapshot(orgId: string) {
  return requestTenantScope(() => db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.current_org_id', ${orgId}, true)`)
    const [org] = await tx.select({
      name: organisations.name, phone: organisations.publicPhone, address: organisations.publicAddress,
      abn: organisations.abn, showAbn: organisations.showPublicAbn, active: organisations.isActive,
      ownerActive: tradies.isActive, publicationEpoch: organisations.storefrontEpoch,
    }).from(organisations).innerJoin(tradies, eq(tradies.id, organisations.ownerId))
      .where(eq(organisations.id, orgId)).limit(1)
    if (!org) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    const ent = await OutboxService.resolveOrgEntitlements(orgId, tx)
    return storefrontSnapshot.parse({
      orgId, version: ent?.version ?? 0, flags: ent?.flags ?? {},
      active: org.active && org.ownerActive, publicationEpoch: org.publicationEpoch,
      profile: { name: org.name, phone: org.phone, address: org.address, abn: org.showAbn ? org.abn : null },
    })
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' }))
}

export async function readOrgDirectory(cursor: string | null) {
  const rows = await db.execute<{ id: string; version: number }>(
    sql`select * from app_private.org_directory(${cursor}::uuid, 101)`,
  )
  const items = rows.slice(0, 100)
  return { items, nextCursor: rows.length > 100 ? items[items.length - 1].id : null }
}
