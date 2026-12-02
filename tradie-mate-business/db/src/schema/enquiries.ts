import { sql } from 'drizzle-orm'
import { check, foreignKey, index, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const enquiryStatus = pgEnum('enquiry_status', ['new', 'replied', 'quoted', 'booked', 'closed', 'spam'])
export const enquiryKind = pgEnum('enquiry_kind', ['booking', 'quote'])

export const enquiries = pgTable('enquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  message: text('message').notNull(),
  status: enquiryStatus('status').default('new').notNull(),
  kind: enquiryKind('kind').default('quote').notNull(),
  email: text('email'),
  preferredTime: timestamp('preferred_time', { withTimezone: true }),
  source: text('source'),
  pagePath: text('page_path'),
  customerId: uuid('customer_id'),
  repliedAt: timestamp('replied_at', { withTimezone: true }),
  closedReason: text('closed_reason'),
  redactedAt: timestamp('redacted_at', { withTimezone: true }),
  jobId: uuid('job_id'),
}, (table) => [
  foreignKey({
    name: 'enquiries_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  unique('enquiries_org_id_id_key').on(table.orgId, table.id),
  check('enquiries_source_check', sql`${table.source} in ('search', 'direct', 'social', 'tradiemate', 'referral', 'other')`),
  check(
    'enquiries_closed_reason_check',
    sql`${table.closedReason} is null or ${table.closedReason} in ('no_reply', 'spam', 'lost', 'not_interested', 'duplicate', 'other')`,
  ),
  index('enquiries_org_id_status_created_at_idx').on(table.orgId, table.status, table.createdAt.desc()),
  index('enquiries_org_site_idx').on(table.orgId, table.siteId),
])
