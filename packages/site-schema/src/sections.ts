import { z } from 'zod'

/**
 * Site section types (ADR-0006 decision 7: sites store sections as JSON
 * and share section types with free profiles). See the
 * "Sections" table in docs/specs/2026-11-28-business-website-and-panel.md.
 *
 * Core-backed sections (Licensed/Insured, Recent work, Reviews, etc.) are read-only
 * in the editor, as specified. This file describes the data structure.
 * The editor and business service enforce the rule.
 */

export const SECTION_TYPES = [
  'emergencyBar',
  'header',
  'hero',
  'trustBar',
  'priceList',
  'licences',
  'recentWork',
  'beforeAfter',
  'reviews',
  'suburbs',
  'guarantee',
  'quoteRequest',
  'bookAndPay',
  'contactArea',
] as const

export type SectionType = (typeof SECTION_TYPES)[number]

const base = z.object({
  id: z.string(),
  hidden: z.boolean().default(false),
})

export const emergencyBarSection = base.extend({
  type: z.literal('emergencyBar'),
  phone: z.string(),
  availability: z.enum(['24/7', 'afterHours', 'weekends']),
})

export const heroSection = base.extend({
  type: z.literal('hero'),
  headline: z.string(),
  subline: z.string().optional(),
  showCallButton: z.boolean().default(false),
})

export const priceListSection = base.extend({
  type: z.literal('priceList'),
  items: z.array(
    z.object({
      name: z.string(),
      // amounts are stored as integer cents (core convention)
      amountCents: z.number().int().nonnegative().optional(),
      kind: z.enum(['from', 'fixed', 'quote']),
    }),
  ),
})

/**
 * Core-backed sections store only display settings. Live data (badges, job photos,
 * reviews) comes from core events at build or render time and stays out of site JSON.
 */
export const coreBackedSection = base.extend({
  type: z.enum(['trustBar', 'licences', 'recentWork', 'beforeAfter', 'reviews', 'bookAndPay']),
})

export const editorOnlySection = base.extend({
  type: z.enum(['header', 'suburbs', 'guarantee', 'quoteRequest', 'contactArea']),
  data: z.record(z.unknown()).default({}),
})

export const section = z.discriminatedUnion('type', [
  emergencyBarSection,
  heroSection,
  priceListSection,
  coreBackedSection,
  editorOnlySection,
])

export type Section = z.infer<typeof section>
