import React from 'react'
import { FlatList, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Avatar, Card, Fab, HeroValue, ListRow, NavHeader, Screen, ScreenFooter } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Expenses'>

const EXPENSES = [
  { supplier: 'Bunnings Warehouse', date: 'Tue 24 Nov', category: 'Materials', amount: '$128.50', gst: '$11.68', hasReceipt: true },
  { supplier: 'Reece Plumbing', date: 'Mon 23 Nov', category: 'Materials', amount: '$342.10', gst: '$31.10', hasReceipt: true },
  { supplier: 'Ampol Milton', date: 'Mon 23 Nov', category: 'Fuel', amount: '$86.40', gst: '$7.85', hasReceipt: true },
  { supplier: 'Total Tools', date: 'Fri 20 Nov', category: 'Tools', amount: '$219.00', gst: '$19.91', hasReceipt: true },
  { supplier: 'Telstra', date: 'Thu 19 Nov', category: 'Phone', amount: '$75.00', gst: '$6.82', hasReceipt: false },
]

export function ExpensesScreen({ navigation }: Props) {
  const styles = useStyles()
  const count = EXPENSES.length
  const receiptCount = EXPENSES.filter((expense) => expense.hasReceipt).length

  return (
    <Screen
      header={<NavHeader title="Expenses" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <View style={styles.scan}>
            <AppText importantForAccessibility="no" accessibilityElementsHidden>Scan a receipt</AppText>
            <Fab icon="camera" accessibilityLabel="Scan a receipt" floating={false} onPress={() => navigation.navigate('AddExpense')} />
          </View>
        </ScreenFooter>
      }
    >
      <FlatList
        data={EXPENSES}
        keyExtractor={(expense) => expense.supplier}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.controls}>
            <Card tone="soft">
              <HeroValue label="November so far" value="$851.00" delta="$77.36 GST you can claim" />
            </Card>
            <ListRow title="Tax report" subtitle="FY 2025-26 · GST to pay $3,359" chevron onPress={() => navigation.navigate('TaxReport')} />
            <AppText variant="label" tone="muted">
              {count} {count === 1 ? 'expense' : 'expenses'} · {receiptCount} of {count} with receipts
            </AppText>
          </View>
        }
        renderItem={({ item }) => (
          <ListRow
            size="lg"
            title={item.supplier}
            subtitle={`${item.date} · ${item.category}\n${item.hasReceipt ? 'Receipt saved' : 'Add receipt'}`}
            leading={<Avatar name={item.supplier} />}
            value={item.amount}
            valueCaption={`GST ${item.gst}`}
            onPress={item.hasReceipt ? undefined : () => navigation.navigate('AddExpense', { receipt: 'telstra' })}
          />
        )}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  list: { paddingTop: t.space.ml, paddingBottom: t.space.m },
  controls: { gap: t.space.sm },
  scan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: t.space.sm },
}))
