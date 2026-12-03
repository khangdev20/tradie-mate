import React from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { JobListScreen } from './JobListScreen'
import { JobDetailScreen } from './JobDetailScreen'
import { NewJobScreen } from './NewJobScreen'
import { QuickJobScreen } from './QuickJobScreen'
import { KnockoffScreen } from './KnockoffScreen'
import { BacklogScreen } from './BacklogScreen'
import { DeadlinesScreen } from './DeadlinesScreen'
import { InvoiceScreen } from '../invoices/InvoiceScreen'
import { SignatureScreen } from '../invoices/SignatureScreen'
import { PaymentScreen } from '../invoices/PaymentScreen'
import { PayOptionsScreen } from '../invoices/PayOptionsScreen'
import { CashPaidScreen } from '../invoices/CashPaidScreen'
import { JobsStackParamList } from '../../app/navigation/types'
import { ThemeProvider } from '@tradiemate/ui-native'

const Stack = createNativeStackNavigator<JobsStackParamList>()

function renderPrototype({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}

export function JobsNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="JobList" component={JobListScreen} />
      <Stack.Screen name="JobDetail" component={JobDetailScreen} />
      <Stack.Screen name="NewJob" component={NewJobScreen} />
      <Stack.Screen name="QuickJob" component={QuickJobScreen} />
      <Stack.Screen name="Invoice" component={InvoiceScreen} />
      <Stack.Screen name="Signature" component={SignatureScreen} />
      <Stack.Screen name="Payment" component={PaymentScreen} />
      <Stack.Group screenLayout={renderPrototype}>
        <Stack.Screen name="Knockoff" component={KnockoffScreen} />
        <Stack.Screen name="Backlog" component={BacklogScreen} />
        <Stack.Screen name="Deadlines" component={DeadlinesScreen} />
        <Stack.Screen name="PayOptions" component={PayOptionsScreen} />
        <Stack.Screen name="CashPaid" component={CashPaidScreen} />
      </Stack.Group>
    </Stack.Navigator>
  )
}
