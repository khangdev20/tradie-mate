import {
  jsonb, pgEnum, pgTable, text, timestamp, uuid,
} from 'drizzle-orm/pg-core'
import type { TemplatePreset } from '@tradiemate/site-schema'

export const templateTier = pgEnum('template_tier', ['free', 'paid'])
export const templateStatus = pgEnum('template_status', ['draft', 'live', 'retired'])

/**
 * Templates: GLOBAL, không theo org (ADR-0009 / spec "Templates from day one").
 * Chỉ seed và admin ghi. Một site trỏ vào một template qua sites.template_id.
 */
export const templates = pgTable('templates', {
  // id ổn định, dùng làm templateId trong SiteDocument và flag template:<id>.
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow().notNull().$onUpdate(() => new Date()),
  name: text('name').notNull(),
  trades: jsonb('trades').$type<string[]>().notNull().default([]),
  tier: templateTier('tier').notNull().default('free'),
  stripePriceId: text('stripe_price_id'),
  preset: jsonb('preset').$type<TemplatePreset>().notNull(),
  previewImages: jsonb('preview_images').$type<string[]>().notNull().default([]),
  status: templateStatus('status').notNull().default('draft'),
})
