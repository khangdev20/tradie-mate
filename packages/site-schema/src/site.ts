import { z } from 'zod'
import { siteTheme } from './theme'
import { layoutSection, siteContent } from './template'

/**
 * Site-schema v2 (ADR-0009, spec 2026-11-29-business-init "Templates from day one").
 * Tách layout (template quyết) khỏi content (tradie sở hữu) để đổi template không mất chữ.
 * v1 không có dữ liệu thật nên không cần migrate.
 */
export const siteDocument = z.object({
  schemaVersion: z.literal(2),
  slug: z.string().min(1),
  templateId: z.string().min(1),
  /** copy từ preset của template; đổi template thì thay toàn bộ layout này. */
  layout: z.array(layoutSection),
  /** brand colour, logo… ghi đè lên preset theme. */
  themeOverrides: siteTheme.partial().default({}),
  /** chữ, giá, ảnh của tradie, keyed theo section type; giữ khi đổi template. */
  content: siteContent.default({}),
})

export type SiteDocument = z.infer<typeof siteDocument>

export function parseSiteDocument(input: unknown): SiteDocument {
  return siteDocument.parse(input)
}
