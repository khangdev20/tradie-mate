import { Fragment, type ReactElement } from 'react'
import type { LayoutSection, SectionType, SiteDocument } from '@tradiemate/site-schema'

/**
 * Component render các section của site, KHÔNG kèm client JS (ADR-0006).
 * Dùng chung ba nơi: profile miễn phí (tradie-mate-web), site publish
 * (business/sites, Astro build tĩnh) và preview trong editor (business/panel),
 * nên một section hiển thị giống hệt ở cả ba.
 *
 * Phase 0: khung + registry. Mỗi section component được điền ở phase dựng UI,
 * theo thiết kế trên canvas (Site*.dc.html trong design/).
 */

export type SectionRenderContext = {
  // Dữ liệu động đổ từ event core lúc build (badge giấy phép, ảnh job, review...).
  // Site JSON chỉ giữ cấu hình; dữ liệu thật đến từ đây.
  coreData?: Record<string, unknown>
}

export type SectionComponent = (props: {
  // Site-schema v2: layout quyết thứ tự + variant; content (chữ, giá, ảnh) đến từ site.content.
  layout: LayoutSection
  content: SiteDocument['content']
  ctx: SectionRenderContext
}) => ReactElement | null

// Init đăng ký section hero; section khác thêm khi dựng UI (ADR-0009 / spec).
import { Hero } from './sections/Hero'

export const sectionRegistry: Partial<Record<SectionType, SectionComponent>> = {
  hero: Hero,
}

/**
 * Render một SiteDocument v2: đi qua layout theo thứ tự, bỏ qua hidden, tra
 * sectionRegistry theo type, truyền content theo type. Section chưa đăng ký bị bỏ.
 */
export function renderSite(site: SiteDocument, ctx: SectionRenderContext = {}): ReactElement {
  return (
    <Fragment>
      {site.layout.map((layout: LayoutSection) => {
        if (layout.hidden) return null
        const Component = sectionRegistry[layout.type]
        if (!Component) return null
        return <Component key={layout.id} layout={layout} content={site.content} ctx={ctx} />
      })}
    </Fragment>
  )
}
