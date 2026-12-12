import React from 'react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { AppTabParamList } from './types'
import { TodayNavigator } from '../../screens/dashboard/TodayNavigator'
import { JobsNavigator } from '../../screens/jobs/JobsNavigator'
import { InvoicesNavigator } from '../../screens/invoices/InvoicesNavigator'
import { ProfileNavigator } from '../../screens/profile/ProfileNavigator'
import { renderTabBar } from './AppTabBar'

const Tab = createBottomTabNavigator<AppTabParamList>()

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