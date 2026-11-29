import { sql } from 'drizzle-orm'
import { check, integer, jsonb, pgTable, primaryKey, timestamp } from 'drizzle-orm/pg-core'
import type { OrgEntitlements } from '@tradiemate/contracts'
import { orgColumns } from './columns'

// Step 5 writes through the worker only, with an atomic version-gated upsert.
export const entitlementsCache = pgTable('entitlements_cache', {
  ...orgColumns(),
  version: integer('version').notNull(),
  flags: jsonb('flags').$type<OrgEntitlements['flags']>().notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.orgId] }),
  check('entitlements_cache_nonnegative_version', sql`${table.version} >= 0`),
])
