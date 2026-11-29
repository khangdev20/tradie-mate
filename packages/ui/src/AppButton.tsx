import React from 'react'

/**
 * v2 recipe: `.btn` base + variant/size classes (globals.css in the web app).
 * Disabled buttons get `.btn:disabled` styling from the recipe CSS.
 */
type AppButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size?: 'sm' | 'lg'
  block?: boolean
}

const variantClass: Record<NonNullable<AppButtonProps['variant']>, string> = {
  primary: 'btn-p',
  secondary: 'btn-s',
  outline: 'btn-o',
  ghost: 'btn-g',
  danger: 'btn-d',
}

/** @deprecated Legacy v2 component. */
export function AppButton({
  variant = 'primary',
  size,
  block,
  className,
  style,
  children,
  ...props
}: AppButtonProps) {
  const classes = [
    'btn',
    variantClass[variant],
    size === 'sm' && 'btn-sm',
    size === 'lg' && 'btn-lg',
    block && 'btn-block',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button type="button" className={classes} style={style} {...props}>
      {children}
    </button>
  )
}
