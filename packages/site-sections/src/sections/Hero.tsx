import type { ReactElement } from 'react'
import type { SectionComponent } from '../index'

/**
 * Hero section (ADR-0009 / spec): the only section registered at initialization.
 * Read tradie-owned copy from site.content.hero and the template-defined variant from layout.
 * Render statically at build time without client-side JavaScript.
 */
export const Hero: SectionComponent = ({ layout, content }): ReactElement | null => {
  const hero = content.hero
  if (!hero) return null

  return (
    <section className={`tm-hero tm-hero--${layout.variant}`} aria-labelledby="hero-title">
      <h1 id="hero-title" className="tm-hero__title">
        {hero.headline}
      </h1>
      {hero.subline ? <p className="tm-hero__subline">{hero.subline}</p> : null}
      {hero.showCallButton ? (
        <a className="tm-hero__call" href="tel:">
          Call now
        </a>
      ) : null}
    </section>
  )
}
