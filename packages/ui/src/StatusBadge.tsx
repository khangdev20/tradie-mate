import React from 'react'

/**
 * v2 recipe: `.badge` — borderless pill, pale background + strong text
 * (e.g. success = #EAF3DE bg / #5B8E1F text).
 */
type StatusBadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  label?: string
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand'
  icon?: React.ReactNode
}

const variantClass: Record<NonNullable<StatusBadgeProps['variant']>, string> = {
  success: 'b-ok',
  warning: 'b-w',
  danger: 'b-d',
  info: 'b-i',
  neutral: 'b-n',
  brand: 'b-c',
}

/** @deprecated Legacy v2 component. */
export function StatusBadge({
  label,
  variant = 'neutral',
  icon,
  className,
  style,
  children,
  ...props
}: StatusBadgeProps) {
  const classes = ['badge', variantClass[variant], className].filter(Boolean).join(' ')

  return (
    <span className={classes} style={style} {...props}>
      {icon && <span className="badge-icon">{icon}</span>}
      {children ?? label}
    </span>
  )
}
