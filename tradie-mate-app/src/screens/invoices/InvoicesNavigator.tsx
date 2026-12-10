import React from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { InvoiceListScreen } from './InvoiceListScreen'
import { InvoiceScreen } from './InvoiceScreen'
import { SignatureScreen } from './SignatureScreen'
import { PaymentScreen } from './PaymentScreen'
import { QuoteScreen } from './QuoteScreen'
import { SnapDocketScreen } from './SnapDocketScreen'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { InvoiceDetailScreen } from './InvoiceDetailScreen'
import { ThemeProvider } from '@tradiemate/ui-native'

const Stack = createNativeStackNavigator<InvoicesStackParamList>()

function renderPrototype({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}

export function InvoicesNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} />
      <Stack.Screen name="InvoiceBuilder" component={InvoiceScreen} />
      <Stack.Screen name="Signature" component={SignatureScreen} />
      <Stack.Screen name="Payment" component={PaymentScreen} />
      <Stack.Group screenLayout={renderPrototype}>
        <Stack.Screen name="Quote" component={QuoteScreen} />
        <Stack.Screen name="SnapDocket" component={SnapDocketScreen} />
      </Stack.Group>
    </Stack.Navigator>
  )
}
