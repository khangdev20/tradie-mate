import React from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { getFocusedRouteNameFromRoute } from '@react-navigation/native'
import { BottomTabBar, useTheme, type IconName, type TabItem } from '@tradiemate/ui-native'

const TAB_META: Record<string, { label: string; icon: IconName }> = {
  Today: { label: 'Today', icon: 'home' },
  Jobs: { label: 'Jobs', icon: 'briefcase' },
  Invoices: { label: 'Invoices', icon: 'receipt' },
  Profile: { label: 'Profile', icon: 'user' },
}

/** The only screens that show the tab bar. */
const TAB_ROOTS = new Set(['Dashboard', 'JobList', 'InvoiceList', 'ProfileMain'])

/**
 * Sub screens whose content runs to the bottom edge. Without the tab bar they need
 * space for the home indicator; screens with a ScreenFooter already leave it.
 */
const NEEDS_BOTTOM_SPACE = new Set([
  'Notifications', 'Calendar', 'QuickJob', 'Signature', 'Knockoff', 'Quote',
  'SyncHealth', 'Earnings', 'Team', 'Documents', 'Customers', 'CustomerDetail', 'Reviews',
  'Supplies', 'Integrations', 'VoiceAgent', 'Language', 'Expenses', 'AddExpense', 'TaxReport',
  'BillingPlan', 'DesignCatalog',
])

function HomeIndicatorSpace() {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  return <View style={{ height: insets.bottom, backgroundColor: colors.bg }} />
}

export function renderTabBar({ state, navigation }: BottomTabBarProps) {
  const active = state.routes[state.index]
  // Undefined until the tab's stack has rendered, which is when it is on its root.
  const screen = getFocusedRouteNameFromRoute(active)
  if (screen && !TAB_ROOTS.has(screen)) {
    return NEEDS_BOTTOM_SPACE.has(screen) ? <HomeIndicatorSpace /> : null
  }

  const items: TabItem[] = state.routes.map((route) => {
    const meta = TAB_META[route.name] ?? { label: route.name, icon: 'home' as IconName }
    return { key: route.key, label: meta.label, icon: meta.icon }
  })
  return (
    <BottomTabBar
      items={items}
      activeKey={active.key}
      onSelect={(key) => {
        const route = state.routes.find((r) => r.key === key)
        if (!route) return
        // tabPress lets a stack that is already focused return to its root.
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
        if (route.key !== active.key && !event.defaultPrevented) navigation.navigate(route.name, route.params)
      }}
    />
  )
}
