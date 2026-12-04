import { sql } from 'drizzle-orm'
import {
  check, foreignKey, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid,
  type PgTableExtraConfigValue,
} from 'drizzle-orm/pg-core'
import type { SiteDocument } from '@tradiemate/site-schema'
import { orgColumns } from './columns'
import { templates } from './templates'

export const siteStatus = pgEnum('site_status', ['draft', 'live', 'suspended', 'archived'])
export const siteBuildStatus = pgEnum('site_build_status', ['queued', 'building', 'succeeded', 'failed'])

export const sites = pgTable('sites', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  slug: text('slug').notNull().unique(),
  // Template the site currently uses (site-schema v2). draft.themeOverrides stores custom theme settings.
  templateId: text('template_id').notNull().references(() => templates.id),
  draft: jsonb('draft').$type<SiteDocument>().notNull(),
  draftRevision: integer('draft_revision').default(0).notNull(),
  desiredVersionId: uuid('desired_version_id'),
  publishedVersionId: uuid('published_version_id'),
  status: siteStatus('status').default('draft').notNull(),
}, (table): PgTableExtraConfigValue[] => [
  check('sites_slug_check', sql`${table.slug} ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'`),
  unique('sites_org_id_unique').on(table.orgId, table.id),
  foreignKey({
    name: 'sites_desired_version_fk',
    columns: [table.orgId, table.id, table.desiredVersionId],
    foreignColumns: [siteVersions.orgId, siteVersions.siteId, siteVersions.id],
  }),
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
  publicationEpoch: integer('publication_epoch').notNull().default(0),
  lifecycleVersion: integer('lifecycle_version').notNull().default(0),
  buildStatus: siteBuildStatus('build_status').default('queued').notNull(),
  queuedAt: timestamp('queued_at', { withTimezone: true }).defaultNow().notNull(),
  builtAt: timestamp('built_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  publishedByProfileId: uuid('published_by_profile_id'),
  r2Prefix: text('r2_prefix'),
  buildError: text('build_error'),
}, (table) => [
  foreignKey({
    name: 'site_versions_site_fk',
    columns: [table.orgId, table.siteId],
    foreignColumns: [sites.orgId, sites.id],
  }).onDelete('cascade'),
  unique('site_versions_org_id_id_key').on(table.orgId, table.id),
  unique('site_versions_number_unique').on(table.orgId, table.siteId, table.number),
  unique('site_versions_org_site_id_unique').on(table.orgId, table.siteId, table.id),
  check('site_versions_positive_number', sql`${table.number} > 0`),
])
