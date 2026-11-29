import { sql } from 'drizzle-orm'
import {
  check, foreignKey, integer, jsonb, pgEnum, pgTable, text, unique, uuid,
  type PgTableExtraConfigValue,
} from 'drizzle-orm/pg-core'
import type { SiteDocument } from '@tradiemate/site-schema'
import { orgColumns } from './columns'
import { templates } from './templates'

export const siteStatus = pgEnum('site_status', ['draft', 'live'])
export const siteBuildStatus = pgEnum('site_build_status', ['queued', 'building', 'live', 'failed'])

export const sites = pgTable('sites', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  slug: text('slug').notNull().unique(),
  // Template site đang dùng (site-schema v2). draft.themeOverrides giữ theme riêng.
  templateId: text('template_id').notNull().references(() => templates.id),
  draft: jsonb('draft').$type<SiteDocument>().notNull(),
  publishedVersionId: uuid('published_version_id'),
  status: siteStatus('status').default('draft').notNull(),
}, (table): PgTableExtraConfigValue[] => [
  unique('sites_org_unique').on(table.orgId),
  unique('sites_org_id_unique').on(table.orgId, table.id),
  foreignKey({
    name: 'sites_published_version_fk',
    columns: [table.orgId, table.id, table.publishedVersionId],
    foreignColumns: [siteVersions.orgId, siteVersions.siteId, siteVersions.id],
  }),
])

export const siteVersions = pgTable('site_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  number: integer('number').notNull(),
  document: jsonb('document').$type<SiteDocument>().notNull(),
  buildStatus: siteBuildStatus('build_status').default('queued').notNull(),
  r2Prefix: text('r2_prefix'),
  buildError: text('build_error'),
}, (table) => [
  foreignKey({
    name: 'site_versions_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  unique('site_versions_number_unique').on(table.orgId, table.siteId, table.number),
  unique('site_versions_org_site_id_unique').on(table.orgId, table.siteId, table.id),
  check('site_versions_positive_number', sql`${table.number} > 0`),
])
