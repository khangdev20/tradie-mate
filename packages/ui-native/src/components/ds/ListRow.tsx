import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText, type TextTone } from './AppText'
import { Icon } from './Icon'

export interface ListRowProps {
  title: string
  subtitle?: string
  subtitleTone?: TextTone
  /** Leading node: Avatar, time column, icon circle… */
  leading?: React.ReactNode
  /** Trailing value text, e.g. "$308.00" or "Connected" */
  value?: string
  valueTone?: TextTone
  /** Smaller line under the value, e.g. "GST $11.68" */
  valueCaption?: string
  /** Custom trailing node (StatusText, Switch, button…) — replaces value */
  trailing?: React.ReactNode
  chevron?: boolean
  onPress?: () => void
  disabled?: boolean
  accessibilityLabel?: string
  accessibilityHint?: string
  /** md = 60px (default), lg = 72px (invoice/doc rows) */
  size?: 'md' | 'lg'
  /** Bold title (line items) */
  emphasis?: boolean
  /** Hairline under the row. Default true; turn off for the last row. */
  divider?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Flat row with a 1px hairline divider. */
export function ListRow({
  title,
  subtitle,
  subtitleTone = 'muted',
  leading,
  value,
  valueTone = 'default',
  valueCaption,
  trailing,
  chevron,
  onPress,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  size = 'md',
  emphasis,
  divider = true,
  style,
  testID,
}: ListRowProps) {
  const styles = useStyles()
  const { colors } = useTheme()

  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <AppText variant={emphasis ? 'navTitle' : 'bodyStrong'} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="label" tone={subtitleTone} style={styles.subtitle}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ??
        (value ? (
          <View style={styles.value}>
            <AppText variant={emphasis ? 'navTitle' : 'bodyStrong'} tone={valueTone}>
              {value}
            </AppText>
            {valueCaption ? (
              <AppText variant="caption" tone="muted">
                {valueCaption}
              </AppText>
            ) : null}
          </View>
        ) : null)}
      {chevron ? <Icon name="chevronRight" size={20} color={colors.textMuted} /> : null}
    </>
  )

  const rowStyle = [styles.row, { minHeight: size === 'lg' ? 72 : 60 }, divider && styles.divider, style]

  if (onPress) {
    const spoken = accessibilityLabel ?? [title, subtitle, value, valueCaption].filter(Boolean).join(', ')
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint}
        accessibilityState={disabled ? { disabled: true } : undefined}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [...rowStyle, disabled && styles.disabled, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    )
  }
  return (
    <View testID={testID} style={rowStyle}>
      {body}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.m, paddingVertical: t.space.s },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  text: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 1 },
  value: { alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
}))
