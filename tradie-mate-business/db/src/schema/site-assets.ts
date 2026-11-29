import { sql } from 'drizzle-orm'
import { bigint, check, foreignKey, index, integer, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { sites } from './sites'

export const siteAssetKind = pgEnum('site_asset_kind', ['photo', 'logo', 'document'])

export const siteAssets = pgTable('site_assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  r2Key: text('r2_key').notNull().unique(),
  kind: siteAssetKind('kind').notNull(),
  altText: text('alt_text'),
  contentType: text('content_type'),
  sha256: text('sha256'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  width: integer('width'),
  height: integer('height'),
  bytes: bigint('bytes', { mode: 'number' }).notNull(),
}, (table) => [
  foreignKey({
    name: 'site_assets_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  unique('site_assets_org_id_id_key').on(table.orgId, table.id),
  unique('site_assets_org_id_site_id_sha256_key').on(table.orgId, table.siteId, table.sha256),
  check('site_assets_sha256_check', sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
  index('site_assets_org_site_idx').on(table.orgId, table.siteId),
  check('site_assets_nonnegative_bytes', sql`${table.bytes} >= 0`),
  check('site_assets_r2_key_prefix', sql`${table.r2Key} like ('sites/' || ${table.siteId}::text || '/%')`),
])
