import { bigint, boolean, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

// Core migration state. The cursor stores source keys, never customer or auth data.
export const identityBackfillProgress = pgTable('identity_backfill_progress', {
  version: text('version').notNull(),
  phase: text('phase').notNull(),
  cursor: text('cursor').array(),
  processed: bigint('processed', { mode: 'bigint' }).default(sql`0`).notNull(),
  completed: boolean('completed').default(false).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [primaryKey({ name: 'identity_backfill_progress_pk', columns: [table.version, table.phase] })])
