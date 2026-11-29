import React from 'react'

/**
 * v2 recipe `.tm-empty-state`: elevated card, dashed border-strong,
 * 52px icon circle on bg-surface, 15/600 title, 12.5 stone description.
 */
type EmptyStateProps = React.HTMLAttributes<HTMLDivElement> & {
  title: string
  description?: string
  action?: React.ReactNode
  /** 24px glyph rendered inside the icon circle; defaults to a neutral outline glyph */
  icon?: React.ReactNode
}

function DefaultGlyph() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01M12 11v5" strokeLinecap="round" />
    </svg>
  )
}

/** @deprecated Legacy v2 component. */
export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
  style,
  ...props
}: EmptyStateProps) {
  const classes = ['tm-empty-state', className].filter(Boolean).join(' ')

  return (
    <div className={classes} style={style} {...props}>
      <div className="tm-empty-icon">{icon ?? <DefaultGlyph />}</div>
      <div className="tm-empty-title">{title}</div>
      {description && <div className="tm-empty-desc">{description}</div>}
      {action && <div className="tm-empty-action">{action}</div>}
    </div>
  )
}
