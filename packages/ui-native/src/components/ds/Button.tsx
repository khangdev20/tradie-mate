import React from 'react'
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useHaptics } from '../../hooks/useHaptics'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'text'
export type ButtonSize = 'lg' | 'md' | 'sm'

export interface ButtonProps {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  /** lg = 56 (screen CTA), md = 52 (inside a card), sm = 44 (inline) */
  size?: ButtonSize
  icon?: IconName
  /** Icon in a circle at the far end, with the label at the start (the sign-in board's button) */
  trailingIcon?: IconName
  fullWidth?: boolean
  loading?: boolean
  disabled?: boolean
  accessibilityHint?: string
  /** Use when the visible label is not enough on its own */
  accessibilityLabel?: string
  /** Use 'link' when it moves to another screen instead of acting */
  role?: 'button' | 'link'
  style?: StyleProp<ViewStyle>
  testID?: string
}

const HEIGHT = { lg: 56, md: 52, sm: 44 } as const

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  trailingIcon,
  fullWidth = variant !== 'text',
  loading = false,
  disabled = false,
  accessibilityHint,
  accessibilityLabel,
  role = 'button',
  style,
  testID,
}: ButtonProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { triggerLight } = useHaptics()
  const inactive = disabled || loading

  const fg =
    variant === 'primary' ? colors.onAccent : variant === 'text' ? colors.accentText : colors.text
  const textVariant = size === 'lg' && variant !== 'text' ? 'button' : size === 'sm' ? 'bodySm' : 'bodyStrong'

  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={variant === 'text' ? { top: 4, bottom: 4 } : undefined}
      onPress={() => {
        triggerLight()
        onPress?.()
      }}
      style={({ pressed }) => [
        styles.base,
        { minHeight: HEIGHT[size] },
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'text' && styles.text,
        fullWidth && styles.fullWidth,
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={[styles.content, trailingIcon && styles.spread]}>
          {icon ? <Icon name={icon} size={18} color={fg} strokeWidth={2} /> : null}
          <AppText variant={textVariant} weight="500" style={{ color: fg }} numberOfLines={1}>
            {label}
          </AppText>
          {trailingIcon ? (
            <View style={styles.trailing}>
              <Icon name={trailingIcon} size={18} color={fg} strokeWidth={2} />
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  base: {
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.ml,
  },
  primary: { backgroundColor: t.colors.accent },
  secondary: { backgroundColor: t.colors.fillButton },
  text: { backgroundColor: 'transparent', paddingHorizontal: 0, alignSelf: 'flex-start' },
  fullWidth: { alignSelf: 'stretch' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
  content: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  spread: { alignSelf: 'stretch', justifyContent: 'space-between' },
  trailing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
}))
