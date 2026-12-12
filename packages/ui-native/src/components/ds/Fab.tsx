import React from 'react'
import { Pressable, type StyleProp, type View, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useHaptics } from '../../hooks/useHaptics'
import { Icon, type IconName } from './Icon'

export interface FabProps {
  accessibilityLabel: string
  onPress?: () => void
  icon?: IconName
  /** Absolutely positioned above the tab bar (default). Set false to place it yourself. */
  floating?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
  /** Set when the button opens a sheet or menu, so screen readers hear its state */
  expanded?: boolean
  ref?: React.Ref<View>
}

/** 56px round primary action ("New job"). The only element allowed a shadow. */
export function Fab({ accessibilityLabel, onPress, icon = 'plus', floating = true, style, testID, expanded, ref }: FabProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { triggerMedium } = useHaptics()
  return (
    <Pressable
      ref={ref}
      testID={testID}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        triggerMedium()
        onPress?.()
      }}
      style={({ pressed }) => [styles.fab, floating && styles.floating, pressed && styles.pressed, style]}
    >
      <Icon name={icon} color={colors.fabFg} />
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  fab: {
    width: t.size.fab,
    height: t.size.fab,
    borderRadius: t.size.fab / 2,
    backgroundColor: t.colors.fabBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...(t.scheme === 'dark'
      ? {
          shadowColor: '#000000',
          shadowOpacity: 0.12,
          shadowRadius: 15,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }
      : null),
  },
  floating: { position: 'absolute', right: t.space.ml, bottom: t.space.ml },
  pressed: { opacity: 0.85 },
}))
