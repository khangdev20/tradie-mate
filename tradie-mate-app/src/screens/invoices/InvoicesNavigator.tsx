import React from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { InvoiceListScreen } from './InvoiceListScreen'
import { InvoiceScreen } from './InvoiceScreen'
import { SignatureScreen } from './SignatureScreen'
import { PaymentScreen } from './PaymentScreen'
import { QuoteScreen } from './QuoteScreen'
import { SnapDocketScreen } from './SnapDocketScreen'
import { CashPaidScreen } from './CashPaidScreen'
import { PayOptionsScreen } from './PayOptionsScreen'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { ThemeProvider } from '@tradiemate/ui-native'

const Stack = createNativeStackNavigator<InvoicesStackParamList>()

function renderPrototype({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}

export function InvoicesNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceBuilder" component={InvoiceScreen} />
      <Stack.Screen name="Signature" component={SignatureScreen} />
      <Stack.Screen name="Payment" component={PaymentScreen} />
      <Stack.Group screenLayout={renderPrototype}>
        <Stack.Screen name="Quote" component={QuoteScreen} />
        <Stack.Screen name="SnapDocket" component={SnapDocketScreen} />
        <Stack.Screen name="CashPaid" component={CashPaidScreen} />
        <Stack.Screen name="PayOptions" component={PayOptionsScreen} />
      </Stack.Group>
    </Stack.Navigator>
  )
}
