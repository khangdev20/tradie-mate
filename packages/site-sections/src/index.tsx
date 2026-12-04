import { Fragment, type ReactElement } from 'react'
import type { LayoutSection, SectionType, SiteDocument } from '@tradiemate/site-schema'

/**
 * Renders site sections without client-side JavaScript (ADR-0006).
 * Shared by free profiles (tradie-mate-web), published sites
 * (business/sites, static Astro builds), and editor previews (business/panel),
 * so sections look the same in all three.
 *
 * Phase 0: scaffold and registry. Section components are implemented during UI development,
 * following the canvas designs (Site*.dc.html in design/).
 */

export type SectionRenderContext = {
  // Dynamic data from core events at build time (licence badges, job photos, reviews, etc.).
  // Site JSON stores only configuration. The data comes from here.
  coreData?: { name?: string; phone?: string | null; address?: string | null; abn?: string | null }
  /** Panel editor preview: demote the hero so the page keeps a single h1 (ADR-0043). */
  headingLevel?: 1 | 2
}

export type SectionComponent = (props: {
  // Site-schema v2: layout sets section order and variants. Copy, prices, and photos come from site.content.
  layout: LayoutSection
  content: SiteDocument['content']
  ctx: SectionRenderContext
}) => ReactElement | null

// Register the hero section at initialization. Add other sections during UI development (ADR-0009 / spec).
import { Hero } from './sections/Hero'

export const sectionRegistry: Partial<Record<SectionType, SectionComponent>> = {
  hero: Hero,
}

/**
 * Render a SiteDocument v2 in layout order, skipping hidden sections. Look up each type in
 * sectionRegistry and pass its matching content. Skip unregistered sections.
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
