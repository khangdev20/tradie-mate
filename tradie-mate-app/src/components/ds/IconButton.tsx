import React from 'react'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { Icon, type IconName } from './Icon'

export interface IconButtonProps {
  icon: IconName
  /** Required: icon-only controls need a spoken name */
  accessibilityLabel: string
  onPress?: () => void
  color?: string
  /** 'plain' = transparent 44px, 'soft' = 44px circle on fill */
  appearance?: 'plain' | 'soft'
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  color,
  appearance = 'plain',
  disabled,
  style,
  testID,
}: IconButtonProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        appearance === 'soft' && styles.soft,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Icon name={icon} color={color ?? colors.text} />
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  base: {
    width: t.size.touch,
    height: t.size.touch,
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soft: { backgroundColor: t.colors.fill, borderRadius: t.size.touch / 2 },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
}))
