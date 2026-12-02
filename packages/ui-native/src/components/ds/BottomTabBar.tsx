import React from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export interface TabItem {
  key: string
  label: string
  icon: IconName
  /** Unread count read out to screen readers and shown as a dot */
  badgeCount?: number
}

export interface BottomTabBarProps {
  items: TabItem[]
  activeKey: string
  onSelect: (key: string) => void
}

/** Default tabs from the design: Today, Jobs, Invoices, Profile. */
export const DEFAULT_TABS: TabItem[] = [
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'jobs', label: 'Jobs', icon: 'briefcase' },
  { key: 'invoices', label: 'Invoices', icon: 'receipt' },
  { key: 'profile', label: 'Profile', icon: 'user' },
]

/**
 * Presentational bottom tab bar. Can be passed to React Navigation's
 * `tabBar` prop later by mapping `state.routes` to `items`.
 */
export function BottomTabBar({ items, activeKey, onSelect }: BottomTabBarProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View accessibilityRole="tablist" style={[styles.root, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {items.map((item) => {
        const active = item.key === activeKey
        const color = active ? colors.text : colors.textSubtle
        const badge = item.badgeCount ? `, ${item.badgeCount} new` : ''
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={`${item.label}${badge}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <View>
              <Icon name={item.icon} color={color} />
              {item.badgeCount ? <View style={styles.badge} /> : null}
            </View>
            <AppText variant="micro" weight={active ? '600' : '500'} style={{ color }}>
              {item.label}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    backgroundColor: t.colors.bg,
  },
  tab: { flex: 1, minHeight: t.size.tabBar, alignItems: 'center', justifyContent: 'center', gap: t.space.xs },
  pressed: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.colors.accentText,
  },
}))
