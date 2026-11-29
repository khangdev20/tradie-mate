import { sql } from 'drizzle-orm'
import { bigint, check, date, foreignKey, integer, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const trafficDaily = pgTable('traffic_daily', {
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  // Calendar day in the organisation's time zone.
  day: date('day').notNull(),
  source: text('source').notNull(),
  visits: integer('visits').default(0).notNull(),
  calls: integer('calls').default(0).notNull(),
  requests: integer('requests').default(0).notNull(),
  pageViews: integer('page_views').default(0).notNull(),
  uniqueVisitors: integer('unique_visitors').default(0).notNull(),
  quoteRequests: integer('quote_requests').default(0).notNull(),
  bookings: integer('bookings').default(0).notNull(),
  paidOnlineCents: bigint('paid_online_cents', { mode: 'bigint' }).default(sql`0`).notNull(),
}, (table) => [
  primaryKey({ columns: [table.orgId, table.siteId, table.day, table.source] }),
  foreignKey({
    name: 'traffic_daily_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  check('traffic_daily_source_check', sql`${table.source} in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other')`),
  check('traffic_daily_measures_check', sql`
    ${table.pageViews} >= 0 and ${table.uniqueVisitors} >= 0 and ${table.quoteRequests} >= 0
    and ${table.bookings} >= 0 and ${table.paidOnlineCents} >= 0
  `),
  check('traffic_daily_nonnegative_counts', sql`
    ${table.visits} >= 0 and ${table.calls} >= 0 and ${table.requests} >= 0
  `),
])
