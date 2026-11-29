import { z } from 'zod'
import { SECTION_TYPES } from './sections'
import { siteTheme } from './theme'

/**
 * Site-schema v2 (ADR-0009, spec 2026-11-29-business-init "Templates from day one").
 *
 * Một site chia hai phần:
 *  - layout: template quyết định (thứ tự + variant của section). KHÔNG chứa chữ, giá, ảnh.
 *  - content: tradie sở hữu (chữ, giá, ảnh), keyed theo section type. Giữ nguyên khi đổi template.
 *
 * Section lấy dữ liệu từ core (licences, recentWork, reviews, trustBar, bookAndPay) KHÔNG
 * có entry trong content; điền lúc build từ event core.
 */

const sectionType = z.enum(SECTION_TYPES)

/** Một ô layout do template quyết định. Không có nội dung. */
export const layoutSection = z.object({
  id: z.string().min(1),
  type: sectionType,
  variant: z.string().min(1),
  hidden: z.boolean().default(false),
})
export type LayoutSection = z.infer<typeof layoutSection>

/** Content thuộc về tradie, keyed theo section type. Giữ khi đổi template. */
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
 * Preset do một template cung cấp: layout + theme. Đổi template = thay layout bằng
 * preset của template mới, giữ content và themeOverrides của tradie.
 */
export const templatePreset = z.object({
  templateId: z.string().min(1),
  sections: z.array(layoutSection),
  theme: siteTheme,
})
export type TemplatePreset = z.infer<typeof templatePreset>

/** Tier của template: free hoặc paid (paid cần flag template:<id> để publish). */
export const templateTier = z.enum(['free', 'paid'])
export type TemplateTier = z.infer<typeof templateTier>
