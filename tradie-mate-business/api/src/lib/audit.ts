import type { BusinessTransaction, DB } from '@tradiemate/business-db'
import { auditLog } from '@tradiemate/business-db/schema'
import { uuidV7 } from './uuid-v7'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function asUuid(value: string | undefined): string | undefined {
  return value && UUID_RE.test(value) ? value : undefined
}

export async function writePanelAudit(
  db: DB | BusinessTransaction,
  input: {
    orgId: string
    accountId?: string
    profileId?: string
    action: string
    entity: string
    entityId?: string
    changes?: Record<string, unknown>
    requestId: string
  },
): Promise<void> {
  await db.insert(auditLog).values({
    id: uuidV7(),
    orgId: input.orgId,
    accountId: asUuid(input.accountId),
    profileId: asUuid(input.profileId),
    action: input.action,
    entity: input.entity,
    entityId: asUuid(input.entityId),
    changes: input.changes,
    requestId: input.requestId,
    source: 'panel',
  })
}
