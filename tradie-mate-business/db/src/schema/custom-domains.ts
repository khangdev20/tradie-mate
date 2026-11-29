import { foreignKey, index, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const customDomainStatus = pgEnum('custom_domain_status', ['pending', 'verifying', 'active', 'error'])

export const customDomains = pgTable('custom_domains', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  hostname: text('hostname').notNull().unique(),
  status: customDomainStatus('status').default('pending').notNull(),
  cfHostnameId: text('cf_hostname_id'),
}, (table) => [
  foreignKey({
    name: 'custom_domains_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  index('custom_domains_org_site_idx').on(table.orgId, table.siteId),
])
