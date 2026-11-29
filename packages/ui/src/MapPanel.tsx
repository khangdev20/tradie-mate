import React from 'react'

/**
 * v2 map surface: `.map-panel` — elevated card frame, content clipped.
 */
type MapPanelProps = React.HTMLAttributes<HTMLDivElement> & {
  height?: number | string
}

/** @deprecated Legacy v2 component. */
export function MapPanel({ children, height = 280, className, style, ...props }: MapPanelProps) {
  const classes = ['map-panel', className].filter(Boolean).join(' ')
  return (
    <div className={classes} style={{ height, ...style }} {...props}>
      {children}
    </div>
  )
}
