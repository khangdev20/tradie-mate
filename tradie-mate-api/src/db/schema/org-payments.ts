import { sql } from 'drizzle-orm'
import {
  boolean, check, date, foreignKey, index, integer, jsonb, pgEnum, pgTable, text,
  timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { invoices } from './invoices'
import { jobs } from './jobs'
import { profiles } from './profiles'
import { organisations } from './teams'

export const paymentAttemptStatus = pgEnum('payment_attempt_status', ['created', 'processing', 'succeeded', 'failed', 'canceled'])
export const paymentLedgerKind = pgEnum('payment_ledger_kind', ['charge', 'refund', 'dispute', 'dispute_won', 'cash', 'adjustment', 'bank_transfer'])
export const purchaseKind = pgEnum('purchase_kind', ['template'])

export const expenses = pgTable('expenses', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  supplier: text('supplier').notNull(),
  amountCents: integer('amount_cents').notNull(),
  gstCents: integer('gst_cents').default(0).notNull(),
  currency: text('currency').default('AUD').notNull(),
  spentOn: date('spent_on').notNull(),
  jobId: uuid('job_id'),
  receiptFile: text('receipt_file'),
  /** Soft delete (ADR-0047). Lists and BAS ignore non-null rows. */
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('expenses_org_id_id_key').on(t.orgId, t.id),
  index('expenses_org_id_spent_on_idx').on(t.orgId, t.spentOn),
  index('expenses_org_id_deleted_at_idx').on(t.orgId, t.deletedAt),
  foreignKey({ name: 'expenses_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }),
  check('expenses_gst_cents_check', sql`${t.gstCents} between 0 and ${t.amountCents}`),
])

export const paymentProviderAccounts = pgTable('payment_provider_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  provider: text('provider').notNull(),
  externalAccountId: text('external_account_id').notNull(),
  status: text('status').notNull(),
  capabilities: text('capabilities').array().default(sql`'{}'::text[]`).notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('payment_provider_accounts_org_id_id_key').on(t.orgId, t.id),
  unique('payment_provider_accounts_provider_external_account_id_key').on(t.provider, t.externalAccountId),
  uniqueIndex('payment_provider_accounts_default_key').on(t.orgId, t.provider).where(sql`${t.isDefault}`),
  check('payment_provider_accounts_provider_check', sql`${t.provider} = 'stripe'`),
])

export const paymentAttempts = pgTable('payment_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  invoiceId: uuid('invoice_id').notNull(),
  providerAccountId: uuid('provider_account_id').notNull(),
  provider: text('provider').notNull(),
  externalId: text('external_id'),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').default('AUD').notNull(),
  method: text('method').notNull(),
  status: paymentAttemptStatus('status').default('created').notNull(),
  requestId: text('request_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('payment_attempts_org_id_id_key').on(t.orgId, t.id),
  unique('payment_attempts_provider_external_id_key').on(t.provider, t.externalId),
  uniqueIndex('payment_attempts_invoice_id_open_key').on(t.invoiceId)
    .where(sql`${t.status} in ('created', 'processing')`),
  index('payment_attempts_org_id_invoice_id_idx').on(t.orgId, t.invoiceId),
  foreignKey({ name: 'payment_attempts_invoice_fk', columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }),
  foreignKey({
    name: 'payment_attempts_provider_account_fk',
    columns: [t.orgId, t.providerAccountId],
    foreignColumns: [paymentProviderAccounts.orgId, paymentProviderAccounts.id],
  }),
  check('payment_attempts_provider_check', sql`${t.provider} = 'stripe'`),
  check('payment_attempts_method_check', sql`${t.method} in ('card', 'card_present', 'bank_transfer')`),
  check('payment_attempts_amount_cents_check', sql`${t.amountCents} > 0`),
])

export const paymentLedger = pgTable('payment_ledger', {
  // UUID v7 supplied by the writer.
  id: uuid('id').primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  kind: paymentLedgerKind('kind').notNull(),
  amountCents: integer('amount_cents').notNull(),
  gstCents: integer('gst_cents').default(0).notNull(),
  feeCents: integer('fee_cents').default(0).notNull(),
  currency: text('currency').default('AUD').notNull(),
  provider: text('provider').notNull(),
  externalId: text('external_id'),
  attemptId: uuid('attempt_id'),
  invoiceId: uuid('invoice_id').notNull(),
  recordedByProfileId: uuid('recorded_by_profile_id'),
  requestId: text('request_id').notNull(),
  providerData: jsonb('provider_data').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('payment_ledger_org_id_id_key').on(t.orgId, t.id),
  unique('payment_ledger_provider_external_id_key').on(t.provider, t.externalId),
  index('payment_ledger_org_id_invoice_id_idx').on(t.orgId, t.invoiceId),
  foreignKey({ name: 'payment_ledger_attempt_fk', columns: [t.orgId, t.attemptId], foreignColumns: [paymentAttempts.orgId, paymentAttempts.id] }),
  foreignKey({ name: 'payment_ledger_invoice_fk', columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }),
  foreignKey({ name: 'payment_ledger_profile_fk', columns: [t.orgId, t.recordedByProfileId], foreignColumns: [profiles.orgId, profiles.id] }),
  check('payment_ledger_provider_check', sql`${t.provider} in ('stripe', 'manual')`),
])

export const invoiceRevisions = pgTable('invoice_revisions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  invoiceId: uuid('invoice_id').notNull(),
  revision: integer('revision').notNull(),
  snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
  businessName: text('business_name').notNull(),
  abn: text('abn'),
  gstRegistered: boolean('gst_registered').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
}, (t) => [
  unique('invoice_revisions_org_id_id_key').on(t.orgId, t.id),
  unique('invoice_revisions_invoice_id_revision_key').on(t.invoiceId, t.revision),
  foreignKey({ name: 'invoice_revisions_invoice_fk', columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }),
  check('invoice_revisions_revision_check', sql`${t.revision} > 0`),
  check('invoice_revisions_abn_check', sql`${t.abn} ~ '^[0-9]{11}$'`),
])

export const reconciliationIssues = pgTable('reconciliation_issues', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  kind: text('kind').notNull(),
  detail: jsonb('detail').$type<Record<string, unknown>>().notNull(),
  raisedAt: timestamp('raised_at', { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedByProfileId: uuid('resolved_by_profile_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('reconciliation_issues_org_id_id_key').on(t.orgId, t.id),
  index('reconciliation_issues_org_id_raised_at_idx').on(t.orgId, t.raisedAt),
  foreignKey({
    name: 'reconciliation_issues_profile_fk',
    columns: [t.orgId, t.resolvedByProfileId],
    foreignColumns: [profiles.orgId, profiles.id],
  }),
  check('reconciliation_issues_provider_check', sql`${t.provider} = 'stripe'`),
])

export const purchases = pgTable('purchases', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  kind: purchaseKind('kind').notNull(),
  itemId: text('item_id').notNull(),
  amountCents: integer('amount_cents').notNull(),
  gstCents: integer('gst_cents').notNull(),
  currency: text('currency').default('AUD').notNull(),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  refundedAt: timestamp('refunded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('purchases_org_id_id_key').on(t.orgId, t.id),
  unique('purchases_provider_external_id_key').on(t.provider, t.externalId),
  check('purchases_gst_cents_check', sql`${t.gstCents} between 0 and ${t.amountCents}`),
  check('purchases_provider_check', sql`${t.provider} = 'stripe'`),
])

export const orgSubscriptions = pgTable('org_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  plan: text('plan').notNull(),
  seats: integer('seats').notNull(),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  status: text('status').notNull(),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('org_subscriptions_org_id_id_key').on(t.orgId, t.id),
  unique('org_subscriptions_org_id_key').on(t.orgId),
  check('org_subscriptions_seats_check', sql`${t.seats} > 0`),
  check('org_subscriptions_provider_check', sql`${t.provider} = 'stripe'`),
])
