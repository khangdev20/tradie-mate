import { boolean, integer, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { PublicOrgProfile } from '@tradiemate/contracts'

export const organisationSnapshots = pgTable('organisation_snapshots', {
  orgId: uuid('org_id').primaryKey(),
  version: integer('version').notNull(),
  publicationEpoch: integer('publication_epoch').notNull().default(0),
  active: boolean('active').notNull(),
  profile: jsonb('profile').$type<PublicOrgProfile>().notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
})
