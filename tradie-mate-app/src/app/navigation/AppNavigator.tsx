import React from 'react'
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { AppTabParamList } from './types'
import { TodayNavigator } from '../../screens/dashboard/TodayNavigator'
import { JobsNavigator } from '../../screens/jobs/JobsNavigator'
import { InvoicesNavigator } from '../../screens/invoices/InvoicesNavigator'
import { ProfileNavigator } from '../../screens/profile/ProfileNavigator'
import { BottomTabBar, type TabItem, type IconName } from '@tradiemate/ui-native'

const Tab = createBottomTabNavigator<AppTabParamList>()

const TAB_META: Record<string, { label: string; icon: IconName }> = {
  Today: { label: 'Today', icon: 'home' },
  Jobs: { label: 'Jobs', icon: 'briefcase' },
  Invoices: { label: 'Invoices', icon: 'receipt' },
  Profile: { label: 'Profile', icon: 'user' },
}

function renderTabBar({ state, navigation }: BottomTabBarProps) {
  const items: TabItem[] = state.routes.map((route) => {
    const meta = TAB_META[route.name] ?? { label: route.name, icon: 'home' as IconName }
    return { key: route.key, label: meta.label, icon: meta.icon }
  })
  const activeKey = state.routes[state.index]?.key
  return (
    <BottomTabBar
      items={items}
      activeKey={activeKey}
      onSelect={(key) => {
        const route = state.routes.find((r) => r.key === key)
        if (route) navigation.navigate(route.name)
      }}
    />
  )
}

export function AppNavigator() {
  return (
    <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Today" component={TodayNavigator} />
      <Tab.Screen name="Jobs" component={JobsNavigator} />
      <Tab.Screen name="Invoices" component={InvoicesNavigator} />
      <Tab.Screen name="Profile" component={ProfileNavigator} />
    </Tab.Navigator>
  )
}