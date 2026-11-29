import React from 'react'

/**
 * v2 recipe: `.card` (elevated, shadow-card) or `.card-s` (surface, flat).
 */
type AppCardProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: 'elevated' | 'surface'
  accent?: boolean // left cta accent bar (Next-Job card pattern)
}

/** @deprecated Legacy v2 component. */
export function AppCard({
  variant = 'elevated',
  accent,
  className,
  style,
  children,
  ...props
}: AppCardProps) {
  const classes = ['card', variant === 'surface' && 'card-s', accent && 'card-accent', className]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} style={style} {...props}>
      {children}
    </div>
  )
}
