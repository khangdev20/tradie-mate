import { z } from 'zod'
import { siteTheme } from './theme'
import { layoutSection, siteContent } from './template'

/**
 * Site-schema v2 (ADR-0009, spec 2026-11-29-business-init "Templates from day one").
 * Keep template-defined layout separate from tradie-owned content so template changes preserve the copy.
 * v1 holds no real data, so migration is unnecessary.
 */
export const siteDocument = z.object({
  schemaVersion: z.literal(2),
  slug: z.string().min(1),
  templateId: z.string().min(1),
  /** Copied from the template preset. Switching templates replaces the entire layout. */
  layout: z.array(layoutSection),
  /** Brand colour, logo, and other overrides for the preset theme. */
  themeOverrides: siteTheme.partial().default({}),
  /** Tradie-owned copy, prices, and photos keyed by section type and preserved when switching templates. */
  content: siteContent.default({}),
})

export type SiteDocument = z.infer<typeof siteDocument>

export function parseSiteDocument(input: unknown): SiteDocument {
  return siteDocument.parse(input)
}
