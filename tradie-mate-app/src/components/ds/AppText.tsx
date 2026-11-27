import React from 'react'
import { Text, type TextProps, type TextStyle } from 'react-native'
import { useTheme, type Palette, type TypeVariant } from '../../theme'

export type TextTone =
  | 'default'
  | 'muted'
  | 'subtle'
  | 'accent'
  | 'warning'
  | 'danger'
  | 'onAccent'
  | 'onInverse'
  | 'ctaTint'

const TONE: Record<TextTone, keyof Palette> = {
  default: 'text',
  muted: 'textMuted',
  subtle: 'textSubtle',
  accent: 'accentText',
  warning: 'warnText',
  danger: 'dangerText',
  onAccent: 'onAccent',
  onInverse: 'onInverse',
  ctaTint: 'ctaTintText',
}

const LARGE: TypeVariant[] = ['display', 'hero', 'titleLg', 'title']

export interface AppTextProps extends TextProps {
  variant?: TypeVariant
  tone?: TextTone
  weight?: '400' | '500' | '600'
  align?: TextStyle['textAlign']
  /** Use tabular figures (money, times, counts). Default true. */
  tabular?: boolean
}

export function AppText({
  variant = 'body',
  tone = 'default',
  weight,
  align,
  tabular = true,
  style,
  maxFontSizeMultiplier,
  ...rest
}: AppTextProps) {
  const theme = useTheme()
  const base = theme.type[variant]
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (LARGE.includes(variant) ? 1.3 : undefined)}
      style={[
        base,
        { color: theme.colors[TONE[tone]] },
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  )
}
