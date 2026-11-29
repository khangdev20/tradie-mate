import { sql } from 'drizzle-orm'
import { check, foreignKey, index, integer, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { tradeDocuments } from './documents'
import { organisations } from './teams'
import { tradies } from './tradies'

export const profileRole = pgEnum('profile_role', ['owner', 'manager', 'tradie'])
export const profileStatus = pgEnum('profile_status', ['invited', 'active', 'removed'])

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  accountId: uuid('account_id').notNull().references(() => tradies.id),
  role: profileRole('role').notNull(),
  displayName: text('display_name').notNull(),
  phone: text('phone'),
  costRateCents: integer('cost_rate_cents'),
  status: profileStatus('status').default('invited').notNull(),
  removedAt: timestamp('removed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('profiles_org_id_id_key').on(t.orgId, t.id),
  unique('profiles_org_id_account_id_key').on(t.orgId, t.accountId),
  index('profiles_account_id_idx').on(t.accountId),
  check('profiles_phone_check', sql`${t.phone} ~ '^\\+[1-9][0-9]{1,14}$'`),
  check('profiles_cost_rate_cents_check', sql`${t.costRateCents} >= 0`),
])

export const profileDocumentShares = pgTable('profile_document_shares', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  profileId: uuid('profile_id').notNull(),
  documentId: uuid('document_id').notNull().references(() => tradeDocuments.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('profile_document_shares_org_id_id_key').on(t.orgId, t.id),
  unique('profile_document_shares_org_id_profile_id_document_id_key').on(t.orgId, t.profileId, t.documentId),
  foreignKey({
    name: 'profile_document_shares_profile_fk',
    columns: [t.orgId, t.profileId],
    foreignColumns: [profiles.orgId, profiles.id],
  }),
])

export const accountBusyTimes = pgTable('account_busy_times', {
  id: uuid('id').defaultRandom().primaryKey(),
  accountId: uuid('account_id').notNull(),
  sourceOrgId: uuid('source_org_id').notNull().references(() => organisations.id),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('account_busy_times_source_org_id_id_key').on(t.sourceOrgId, t.id),
  index('account_busy_times_account_id_starts_at_idx').on(t.accountId, t.startsAt),
  foreignKey({
    name: 'account_busy_times_profile_account_fk',
    columns: [t.sourceOrgId, t.accountId],
    foreignColumns: [profiles.orgId, profiles.accountId],
  }),
  check('account_busy_times_ends_at_check', sql`${t.endsAt} > ${t.startsAt}`),
])
