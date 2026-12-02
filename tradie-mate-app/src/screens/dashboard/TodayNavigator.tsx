import React from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { DashboardScreen } from './DashboardScreen'
import { NotificationsScreen } from '../notifications/NotificationsScreen'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { TodayStackParamList } from '../../app/navigation/types'

const Stack = createNativeStackNavigator<TodayStackParamList>()

export function TodayNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Dashboard" component={DashboardScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Calendar" component={CalendarScreen} />
    </Stack.Navigator>
  )
}