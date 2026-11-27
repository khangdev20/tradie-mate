import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText, type TextTone } from './AppText'
import { Icon, type IconName } from './Icon'
import { StatusDot } from './Status'

export type BannerTone = 'danger' | 'warning' | 'positive' | 'neutral'

export interface BannerProps {
  title: string
  message?: string
  tone?: BannerTone
  /** Leading icon (Knock-off moon, offline) */
  icon?: IconName
  /** Show a status dot before the title instead of an icon (Offline) */
  dot?: boolean
  /** Right-aligned text, e.g. "8 h 30 min to go" */
  trailingText?: string
  onPress?: () => void
  accessibilityHint?: string
  /** 'card' = 16px radius block (default), 'strip' = 44px tall single line (Knock-off on Today) */
  layout?: 'card' | 'strip'
  style?: StyleProp<ViewStyle>
}

const TEXT: Record<BannerTone, TextTone> = {
  danger: 'danger',
  warning: 'warning',
  positive: 'ctaTint',
  neutral: 'default',
}

export function Banner({
  title,
  message,
  tone = 'neutral',
  icon,
  dot,
  trailingText,
  onPress,
  accessibilityHint,
  layout = 'card',
  style,
}: BannerProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const textTone = TEXT[tone]
  const iconColor =
    tone === 'danger' ? colors.dangerText : tone === 'warning' ? colors.warnText : tone === 'positive' ? colors.ctaTintText : colors.text

  const content =
    layout === 'strip' ? (
      <>
        <View style={styles.inline}>
          {icon ? <Icon name={icon} size={18} color={iconColor} /> : null}
          <AppText variant="label" weight="500" tone={textTone}>
            {title}
          </AppText>
        </View>
        {trailingText ? (
          <AppText variant="label" tone={tone === 'positive' ? 'accent' : 'muted'}>
            {trailingText}
          </AppText>
        ) : null}
      </>
    ) : (
      <>
        <View style={styles.inline}>
          {dot ? <StatusDot tone={tone === 'positive' ? 'positive' : tone === 'neutral' ? 'warning' : tone} /> : null}
          {icon ? <Icon name={icon} size={18} color={iconColor} /> : null}
          <AppText variant="bodyStrong" weight="600" tone={textTone} style={styles.flex}>
            {title}
          </AppText>
        </View>
        {message ? (
          <AppText variant="label" tone={tone === 'neutral' ? 'muted' : textTone} style={styles.message}>
            {message}
          </AppText>
        ) : null}
      </>
    )

  const containerStyle = [styles.base, styles[tone], layout === 'strip' ? styles.strip : styles.card, style]
  const spoken = [title, message, trailingText].filter(Boolean).join('. ')

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [...containerStyle, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    )
  }
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'danger' ? 'polite' : 'none'}
      style={containerStyle}
    >
      {content}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  base: { borderRadius: t.radius.card },
  card: { paddingVertical: t.space.m, paddingHorizontal: 18 },
  strip: {
    minHeight: t.size.touch,
    borderRadius: t.radius.control,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  danger: { backgroundColor: t.colors.dangerTint },
  warning: { backgroundColor: t.colors.warnTint },
  positive: { backgroundColor: t.colors.ctaTint },
  neutral: { backgroundColor: t.colors.fill },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, flexShrink: 1 },
  flex: { flex: 1 },
  message: { marginTop: 2 },
  pressed: { opacity: 0.85 },
}))
