import React from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { ProfileStackParamList } from '../../app/navigation/types'
import { ProfileScreen } from '../profile/ProfileScreen'
import { SyncHealthScreen } from '../settings/SyncHealthScreen'
import { EarningsScreen } from '../earnings/EarningsScreen'
import { TeamScreen } from '../team/TeamScreen'
import { DocumentsScreen } from '../documents/DocumentsScreen'
import { CustomersScreen } from '../customers/CustomersScreen'
import { CustomerDetailScreen } from '../customers/CustomerDetailScreen'
import { ReviewsScreen } from '../reviews/ReviewsScreen'
import { SuppliesScreen } from '../supplies/SuppliesScreen'
import { IntegrationsScreen } from '../integrations/IntegrationsScreen'
import { VoiceAgentScreen } from '../voice-agent/VoiceAgentScreen'
import { LanguageScreen } from '../settings/LanguageScreen'
import { DesignCatalogScreen } from '../dev/DesignCatalogScreen'
import { OfflineScreen } from '../dev/OfflineScreen'
import { ExpensesScreen } from '../expenses/ExpensesScreen'
import { AddExpenseScreen } from '../expenses/AddExpenseScreen'
import { TaxReportScreen } from '../expenses/TaxReportScreen'
import { PayoutSetupScreen } from './PayoutSetupScreen'
import { ReadinessScreen } from './ReadinessScreen'
import { InviteScreen } from './InviteScreen'
import { AccountScreen } from './AccountScreen'
import { WebsiteScreen } from './WebsiteScreen'
import { SettingsScreen } from '../settings/SettingsScreen'
import { ThemeProvider } from '@tradiemate/ui-native'

const Stack = createNativeStackNavigator<ProfileStackParamList>()

function renderPrototype({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}

export function ProfileNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProfileMain" component={ProfileScreen} />
      <Stack.Screen name="SyncHealth" component={SyncHealthScreen} />
      <Stack.Screen name="Earnings" component={EarningsScreen} />
      <Stack.Screen name="Team" component={TeamScreen} />
      <Stack.Screen name="Documents" component={DocumentsScreen} />
      <Stack.Screen name="Customers" component={CustomersScreen} />
      <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} />
      <Stack.Screen name="Reviews" component={ReviewsScreen} />
      <Stack.Screen name="Supplies" component={SuppliesScreen} />
      <Stack.Screen name="Integrations" component={IntegrationsScreen} />
      <Stack.Screen name="VoiceAgent" component={VoiceAgentScreen} />
      <Stack.Screen name="Language" component={LanguageScreen} />
      <Stack.Group screenLayout={renderPrototype}>
        <Stack.Screen name="Expenses" component={ExpensesScreen} />
        <Stack.Screen name="AddExpense" component={AddExpenseScreen} />
        <Stack.Screen name="TaxReport" component={TaxReportScreen} />
        <Stack.Screen name="PayoutSetup" component={PayoutSetupScreen} />
        <Stack.Screen name="Readiness" component={ReadinessScreen} />
        <Stack.Screen name="Invite" component={InviteScreen} />
        <Stack.Screen name="Account" component={AccountScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Website" component={WebsiteScreen} />
      </Stack.Group>
      {__DEV__ ? <Stack.Screen name="DesignCatalog" component={DesignCatalogScreen} /> : null}
      {__DEV__ ? <Stack.Screen name="Offline" component={OfflineScreen} layout={renderPrototype} /> : null}
    </Stack.Navigator>
  )
}
