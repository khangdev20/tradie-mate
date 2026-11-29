import type { ReactElement } from 'react'
import type { SectionComponent } from '../index'

/**
 * Hero section (ADR-0009 / spec): section duy nhất đăng ký ở init.
 * Lấy chữ từ site.content.hero (tradie sở hữu); variant từ layout (template quyết).
 * KHÔNG client JS — render tĩnh lúc build.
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
