import React, { useEffect, useRef } from 'react'
import { Animated, LayoutAnimation, Pressable, View } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export interface ExpandableOptionProps {
  title: string
  subtitle?: string
  icon: IconName
  expanded: boolean
  onToggle: () => void
  /** Panel content shown when expanded */
  children: React.ReactNode
  divider?: boolean
  testID?: string
}

/** Disclosure row with a round icon and rotating chevron (Other ways to pay). */
export function ExpandableOption({
  title,
  subtitle,
  icon,
  expanded,
  onToggle,
  children,
  divider = true,
  testID,
}: ExpandableOptionProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const rotate = useRef(new Animated.Value(expanded ? 1 : 0)).current

  useEffect(() => {
    if (reduced) {
      rotate.setValue(expanded ? 1 : 0)
      return
    }
    Animated.timing(rotate, { toValue: expanded ? 1 : 0, duration: 180, useNativeDriver: true }).start()
  }, [expanded, reduced, rotate])

  const spin = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] })

  return (
    <View style={divider && styles.divider}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        accessibilityState={{ expanded }}
        onPress={() => {
          if (!reduced) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
          onToggle()
        }}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.iconCircle}>
          <Icon name={icon} color={colors.text} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong">{title}</AppText>
          {subtitle ? (
            <AppText variant="label" tone="muted" style={styles.subtitle}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <Animated.View style={{ transform: [{ rotate: spin }] }}>
          <Icon name="chevronRight" size={20} color={colors.textMuted} />
        </Animated.View>
      </Pressable>
      {expanded ? <View style={styles.panel}>{children}</View> : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: t.size.rowLg, paddingVertical: t.space.sm },
  iconCircle: {
    width: t.size.touch,
    height: t.size.touch,
    borderRadius: t.size.touch / 2,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 2 },
  panel: { paddingTop: t.space.xs, paddingBottom: t.space.ml },
  pressed: { opacity: 0.7 },
}))
