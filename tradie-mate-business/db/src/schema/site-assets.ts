import { sql } from 'drizzle-orm'
import { bigint, check, foreignKey, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const siteAssets = pgTable('site_assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  r2Key: text('r2_key').notNull().unique(),
  kind: text('kind').notNull(),
  width: integer('width'),
  height: integer('height'),
  bytes: bigint('bytes', { mode: 'number' }).notNull(),
}, (table) => [
  foreignKey({
    name: 'site_assets_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  index('site_assets_org_site_idx').on(table.orgId, table.siteId),
  check('site_assets_nonnegative_bytes', sql`${table.bytes} >= 0`),
  check('site_assets_r2_key_prefix', sql`${table.r2Key} like ('sites/' || ${table.siteId}::text || '/%')`),
])
