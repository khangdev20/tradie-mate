import { timestamp, uuid } from 'drizzle-orm/pg-core'

export function orgColumns() {
  return {
    // Core's tradie_groups.id is an external identifier (ADR-0007).
    orgId: uuid('org_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow().notNull().$onUpdate(() => new Date()),
  }
}
