import { sql } from 'drizzle-orm'
import {
  bigint, check, date, foreignKey, index, integer, pgEnum, pgTable, primaryKey, text, timestamp,
  unique, uuid,
} from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const trafficEventKind = pgEnum('traffic_event_kind', ['view', 'call_tap', 'quote_request', 'booking', 'payment'])

// The migration partitions by occurred_at. PostgreSQL includes it in every unique key.
export const trafficEvents = pgTable('traffic_events', {
  id: uuid('id').notNull(), // UUID v7 supplied by the writer
  orgId: uuid('org_id').notNull(),
  siteId: uuid('site_id').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
  kind: trafficEventKind('kind').notNull(),
  path: text('path'),
  source: text('source'),
  device: text('device'),
  visitorHash: text('visitor_hash'),
}, (t) => [
  primaryKey({ name: 'traffic_events_id_occurred_at_pk', columns: [t.id, t.occurredAt] }),
  unique('traffic_events_org_id_id_occurred_at_key').on(t.orgId, t.id, t.occurredAt),
  index('traffic_events_org_id_site_id_occurred_at_idx').on(t.orgId, t.siteId, t.occurredAt),
  foreignKey({
    name: 'traffic_events_site_fk',
    columns: [t.orgId, t.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  check('traffic_events_source_check', sql`${t.source} in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other')`),
])

export const orgDailyFacts = pgTable('org_daily_facts', {
  ...orgColumns(),
  day: date('day').notNull(),
  jobTypeId: uuid('job_type_id').notNull(),
  jobsDone: integer('jobs_done').default(0).notNull(),
  revenueCents: bigint('revenue_cents', { mode: 'bigint' }).default(sql`0`).notNull(),
  costCents: bigint('cost_cents', { mode: 'bigint' }).default(sql`0`).notNull(),
  labourMinutes: integer('labour_minutes').default(0).notNull(),
  drivingMinutes: integer('driving_minutes').default(0).notNull(),
  quotesSent: integer('quotes_sent').default(0).notNull(),
  quotesWon: integer('quotes_won').default(0).notNull(),
  enquiries: integer('enquiries').default(0).notNull(),
  paidOnlineCents: bigint('paid_online_cents', { mode: 'bigint' }).default(sql`0`).notNull(),
}, (t) => [
  primaryKey({ name: 'org_daily_facts_org_id_day_job_type_id_pk', columns: [t.orgId, t.day, t.jobTypeId] }),
  check('org_daily_facts_counts_check', sql`
    ${t.jobsDone} >= 0 and ${t.labourMinutes} >= 0 and ${t.drivingMinutes} >= 0
    and ${t.quotesSent} >= 0 and ${t.quotesWon} >= 0 and ${t.enquiries} >= 0
  `),
])

export const digestSends = pgTable('digest_sends', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  weekStart: date('week_start').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  openedAt: timestamp('opened_at', { withTimezone: true }),
}, (t) => [
  unique('digest_sends_org_id_id_key').on(t.orgId, t.id),
  unique('digest_sends_org_id_week_start_key').on(t.orgId, t.weekStart),
])
