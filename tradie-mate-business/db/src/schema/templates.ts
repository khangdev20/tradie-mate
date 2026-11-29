import { sql } from 'drizzle-orm'
import { check, index, integer, jsonb, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type { TemplatePreset } from '@tradiemate/site-schema'

export const templateTier = pgEnum('template_tier', ['free', 'paid', 'premium'])
export const templateStatus = pgEnum('template_status', ['draft', 'live', 'retired'])

/**
 * Templates are global across orgs (ADR-0009 / spec "Templates from day one").
 * Only the seed script and admins write templates. Each site references one via sites.template_id.
 */
export const templates = pgTable('templates', {
  // Stable ID used as templateId in SiteDocument and in the template:<id> flag.
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  name: text('name').notNull(),
  trades: text('trades').array().notNull().default(sql`'{}'::text[]`),
  tier: templateTier('tier').$type<'free' | 'paid'>().notNull().default('free'),
  priceCents: integer('price_cents').default(0).notNull(),
  currency: text('currency').default('AUD').notNull(),
  presetVersion: integer('preset_version').default(1).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  stripePriceId: text('stripe_price_id'),
  preset: jsonb('preset').$type<TemplatePreset>().notNull(),
  previewImages: jsonb('preview_images').$type<string[]>().notNull().default([]),
  status: templateStatus('status').notNull().default('draft'),
}, (table) => [
  index('templates_trades_idx').using('gin', table.trades),
  check('templates_price_cents_check', sql`${table.priceCents} >= 0`),
  check('templates_preset_version_check', sql`${table.presetVersion} > 0`),
])

// The existing publish gate checks paid templates for the template entitlement.
templates.tier.mapFromDriverValue = (value) => value === 'premium' ? 'paid' : value
