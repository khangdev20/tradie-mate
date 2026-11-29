import { sql } from 'drizzle-orm'
import { check, date, foreignKey, index, integer, numeric, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { customers } from './customers'
import { jobs } from './jobs'
import { invoiceItemKind, invoices } from './invoices'
import { organisations } from './teams'

export const quoteStatus = pgEnum('quote_status', ['draft', 'sent', 'accepted', 'declined', 'expired'])
export const quoteEventKind = pgEnum('quote_event_kind', ['sent', 'opened', 'accepted', 'declined', 'expired'])

export const quotes = pgTable('quotes', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  customerId: uuid('customer_id').notNull(),
  jobId: uuid('job_id'),
  invoiceId: uuid('invoice_id'),
  status: quoteStatus('status').default('draft').notNull(),
  totalCents: integer('total_cents').notNull(),
  gstCents: integer('gst_cents').notNull(),
  currency: text('currency').default('AUD').notNull(),
  validUntil: date('valid_until'),
  linkToken: text('link_token'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('quotes_org_id_id_key').on(t.orgId, t.id),
  unique('quotes_link_token_key').on(t.linkToken),
  index('quotes_org_id_status_created_at_idx').on(t.orgId, t.status, t.createdAt.desc()),
  foreignKey({ name: 'quotes_customer_fk', columns: [t.orgId, t.customerId], foreignColumns: [customers.orgId, customers.id] }),
  foreignKey({ name: 'quotes_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }),
  foreignKey({ name: 'quotes_invoice_fk', columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }),
  check('quotes_total_cents_check', sql`${t.totalCents} >= 0`),
  check('quotes_gst_cents_check', sql`${t.gstCents} between 0 and ${t.totalCents}`),
])

export const quoteItems = pgTable('quote_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  quoteId: uuid('quote_id').notNull(),
  description: text('description').notNull(),
  qty: numeric('qty', { precision: 10, scale: 3 }).notNull(),
  unit: text('unit').default('item').notNull(),
  kind: invoiceItemKind('kind').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
  gstCents: integer('gst_cents').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('quote_items_org_id_id_key').on(t.orgId, t.id),
  index('quote_items_org_id_quote_id_sort_order_idx').on(t.orgId, t.quoteId, t.sortOrder),
  foreignKey({
    name: 'quote_items_quote_fk',
    columns: [t.orgId, t.quoteId],
    foreignColumns: [quotes.orgId, quotes.id],
  }).onDelete('cascade'),
  check('quote_items_qty_check', sql`${t.qty} > 0`),
  check('quote_items_unit_price_cents_check', sql`${t.unitPriceCents} >= 0`),
  check('quote_items_gst_cents_check', sql`${t.gstCents} between 0 and ${t.lineTotalCents}`),
])

export const quoteEvents = pgTable('quote_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  quoteId: uuid('quote_id').notNull(),
  kind: quoteEventKind('kind').notNull(),
  at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
  reason: text('reason'),
}, (t) => [
  unique('quote_events_org_id_id_key').on(t.orgId, t.id),
  index('quote_events_org_id_quote_id_at_idx').on(t.orgId, t.quoteId, t.at),
  foreignKey({
    name: 'quote_events_quote_fk',
    columns: [t.orgId, t.quoteId],
    foreignColumns: [quotes.orgId, quotes.id],
  }).onDelete('cascade'),
])
