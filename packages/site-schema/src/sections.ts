import { z } from 'zod'

/**
 * Các loại section của site (ADR-0006 quyết định 7: site lưu dạng JSON các
 * section, cùng kiểu section với profile miễn phí). Danh sách theo bảng
 * "Sections" trong spec docs/specs/2026-11-28-business-website-and-panel.md.
 *
 * Section lấy nội dung từ core (Licensed/Insured, Recent work, Reviews...) KHÔNG
 * cho editor nhập tay — đó là luật editor trong spec. Ở đây chỉ mô tả cấu trúc
 * dữ liệu; luật enforce nằm ở editor/business.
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
      // tiền lưu integer cents (quy ước core)
      amountCents: z.number().int().nonnegative().optional(),
      kind: z.enum(['from', 'fixed', 'quote']),
    }),
  ),
})

/**
 * Section đọc từ core chỉ giữ cấu hình hiển thị; dữ liệu thật (badge, ảnh job,
 * review) được đổ vào lúc build/render từ event core, không lưu trong site JSON.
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
