import { sql } from 'drizzle-orm'
import { check, date, foreignKey, integer, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const trafficDaily = pgTable('traffic_daily', {
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  day: date('day').notNull(),
  source: text('source').notNull(),
  visits: integer('visits').default(0).notNull(),
  calls: integer('calls').default(0).notNull(),
  requests: integer('requests').default(0).notNull(),
}, (table) => [
  primaryKey({ columns: [table.orgId, table.siteId, table.day, table.source] }),
  foreignKey({
    name: 'traffic_daily_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  check('traffic_daily_nonnegative_counts', sql`
    ${table.visits} >= 0 and ${table.calls} >= 0 and ${table.requests} >= 0
  `),
])
