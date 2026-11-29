import { z } from 'zod'
import { SECTION_TYPES } from './sections'
import { siteTheme } from './theme'

/**
 * Site-schema v2 (ADR-0009, spec 2026-11-29-business-init "Templates from day one").
 *
 * A site has two parts:
 *  - layout: the template sets section order and variants. This layout contains no copy, prices, or photos.
 *  - content: tradie-owned copy, prices, and photos keyed by section type and preserved when switching templates.
 *
 * Core-backed sections (licences, recentWork, reviews, trustBar, bookAndPay) have no
 * content entry. Core events supply their data at build time.
 */

const sectionType = z.enum(SECTION_TYPES)

/** A template-defined layout slot with no content. */
export const layoutSection = z.object({
  id: z.string().min(1),
  type: sectionType,
  variant: z.string().min(1),
  hidden: z.boolean().default(false),
})
export type LayoutSection = z.infer<typeof layoutSection>

/** Tradie-owned content keyed by section type and preserved when switching templates. */
export const siteContent = z.object({
  hero: z
    .object({
      headline: z.string(),
      subline: z.string().optional(),
      showCallButton: z.boolean().default(false),
    })
    .optional(),
  priceList: z
    .object({
      items: z.array(
        z.object({
          name: z.string(),
          amountCents: z.number().int().nonnegative().optional(),
          kind: z.enum(['from', 'fixed', 'quote']),
        }),
      ),
    })
    .optional(),
  emergencyBar: z
    .object({
      phone: z.string(),
      availability: z.enum(['24/7', 'afterHours', 'weekends']),
    })
    .optional(),
  header: z.record(z.unknown()).optional(),
  suburbs: z.record(z.unknown()).optional(),
  guarantee: z.record(z.unknown()).optional(),
  quoteRequest: z.record(z.unknown()).optional(),
  contactArea: z.record(z.unknown()).optional(),
})
export type SiteContent = z.infer<typeof siteContent>

/**
 * A template provides a layout and theme preset. Switching templates replaces the layout with
 * the new template's preset and preserves the tradie's content and themeOverrides.
 */
export const templatePreset = z.object({
  templateId: z.string().min(1),
  sections: z.array(layoutSection),
  theme: siteTheme,
})
export type TemplatePreset = z.infer<typeof templatePreset>

/** Template tier: free or paid (paid templates require the template:<id> flag to publish). */
export const templateTier = z.enum(['free', 'paid'])
export type TemplateTier = z.infer<typeof templateTier>
