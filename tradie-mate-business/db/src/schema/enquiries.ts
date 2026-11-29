import { foreignKey, index, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const enquiries = pgTable('enquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  message: text('message').notNull(),
  status: text('status').default('new').notNull(),
  jobId: uuid('job_id'),
}, (table) => [
  foreignKey({
    name: 'enquiries_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  index('enquiries_org_site_idx').on(table.orgId, table.siteId),
])
