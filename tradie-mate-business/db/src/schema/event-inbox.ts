import { sql } from 'drizzle-orm'
import { check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'

// Step 5 ignores duplicate event IDs. Keep the type open to future core events.
export const eventInbox = pgTable('event_inbox', {
  eventId: uuid('event_id').primaryKey(),
  ...orgColumns(),
  version: integer('version').notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
}, (table) => [
  index('event_inbox_org_idx').on(table.orgId),
  check('event_inbox_nonnegative_version', sql`${table.version} >= 0`),
])
