import type { ReactElement } from 'react'
import type { SectionComponent } from '../index'

/**
 * Hero section (ADR-0009 / spec): the only section registered at initialization.
 * Read tradie-owned copy from site.content.hero and the template-defined variant from layout.
 * Render statically at build time without client-side JavaScript.
 */
export const Hero: SectionComponent = ({ layout, content, ctx }): ReactElement | null => {
  const hero = content.hero
  if (!hero) return null

  const phone = ctx.coreData?.phone?.replace(/[^+\d]/g, '')
  const callHref = phone && /^\+?\d{5,20}$/.test(phone) ? `tel:${phone}` : null
  const Heading = ctx.headingLevel === 2 ? 'h2' : 'h1'

  return (
    <section className={`tm-hero tm-hero--${layout.variant}`} aria-labelledby="hero-title">
      <Heading id="hero-title" className="tm-hero__title">
        {hero.headline}
      </Heading>
      {hero.subline ? <p className="tm-hero__subline">{hero.subline}</p> : null}
      {hero.showCallButton && callHref ? (
        <a className="tm-hero__call" href={callHref}>
          Call now
        </a>
      ) : null}
    </section>
  )
}
