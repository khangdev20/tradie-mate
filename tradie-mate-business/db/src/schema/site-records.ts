import { sql } from 'drizzle-orm'
import { bigint, boolean, check, foreignKey, index, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { orgColumns } from './columns'
import { customDomains } from './custom-domains'
import { enquiries } from './enquiries'
import { sites } from './sites'

export const siteSlugs = pgTable('site_slugs', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  siteId: uuid('site_id').notNull(),
  slug: text('slug').notNull(),
  isCurrent: boolean('is_current').default(true).notNull(),
  retiredAt: timestamp('retired_at', { withTimezone: true }),
}, (t) => [
  unique('site_slugs_org_id_id_key').on(t.orgId, t.id),
  unique('site_slugs_slug_key').on(t.slug),
  uniqueIndex('site_slugs_org_id_site_id_current_key').on(t.orgId, t.siteId).where(sql`${t.isCurrent}`),
  foreignKey({ name: 'site_slugs_site_fk', columns: [t.orgId, t.siteId], foreignColumns: [sites.orgId, sites.id] }).onDelete('cascade'),
  check('site_slugs_slug_check', sql`${t.slug} ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'`),
])

export const enquiryPhotos = pgTable('enquiry_photos', {
  id: uuid('id').defaultRandom().primaryKey(),
  ...orgColumns(),
  enquiryId: uuid('enquiry_id').notNull(),
  r2Key: text('r2_key').notNull(),
  bytes: bigint('bytes', { mode: 'bigint' }).notNull(),
}, (t) => [
  unique('enquiry_photos_org_id_id_key').on(t.orgId, t.id),
  unique('enquiry_photos_r2_key_key').on(t.r2Key),
  index('enquiry_photos_org_id_enquiry_id_idx').on(t.orgId, t.enquiryId),
  foreignKey({
    name: 'enquiry_photos_enquiry_fk',
    columns: [t.orgId, t.enquiryId],
    foreignColumns: [enquiries.orgId, enquiries.id],
  }).onDelete('cascade'),
  check('enquiry_photos_bytes_check', sql`${t.bytes} >= 0`),
])

export const domainChecks = pgTable('domain_checks', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull(),
  domainId: uuid('domain_id').notNull(),
  checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  dnsOk: boolean('dns_ok').notNull(),
  sslOk: boolean('ssl_ok').notNull(),
  errorCode: text('error_code'),
}, (t) => [
  unique('domain_checks_org_id_id_key').on(t.orgId, t.id),
  index('domain_checks_org_id_domain_id_checked_at_idx').on(t.orgId, t.domainId, t.checkedAt.desc()),
  foreignKey({
    name: 'domain_checks_domain_fk',
    columns: [t.orgId, t.domainId],
    foreignColumns: [customDomains.orgId, customDomains.id],
  }).onDelete('cascade'),
])
