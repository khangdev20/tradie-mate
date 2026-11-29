import { sql } from 'drizzle-orm'
import { boolean, check, foreignKey, index, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const customDomainStatus = pgEnum('custom_domain_status', ['pending', 'verifying', 'active', 'error', 'removed'])

export const customDomains = pgTable('custom_domains', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  hostname: text('hostname').notNull(),
  status: customDomainStatus('status').default('pending').notNull(),
  cfHostnameId: text('cf_hostname_id'),
  verificationToken: text('verification_token'),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  errorCode: text('error_code'),
  sslStatus: text('ssl_status'),
  applePayRegisteredAt: timestamp('apple_pay_registered_at', { withTimezone: true }),
  isPrimary: boolean('is_primary').default(false).notNull(),
}, (table) => [
  foreignKey({
    name: 'custom_domains_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  unique('custom_domains_org_id_id_key').on(table.orgId, table.id),
  uniqueIndex('custom_domains_hostname_active_key').on(table.hostname).where(sql`${table.status} <> 'removed'`),
  check('custom_domains_hostname_check', sql`${table.hostname} = lower(${table.hostname})`),
  index('custom_domains_org_site_idx').on(table.orgId, table.siteId),
])
