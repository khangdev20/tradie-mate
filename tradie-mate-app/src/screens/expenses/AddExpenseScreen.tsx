import React, { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AmountField, AppText, Banner, Button, ChipGroup, FieldRow, NavHeader, ScanFrame, Screen, ScreenFooter, TextField } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'AddExpense'>
type Category = 'Materials' | 'Fuel' | 'Tools' | 'Phone' | 'Other'

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'Materials', label: 'Materials' },
  { value: 'Fuel', label: 'Fuel' },
  { value: 'Tools', label: 'Tools' },
  { value: 'Phone', label: 'Phone' },
  { value: 'Other', label: 'Other' },
]

const SCANNED = { supplier: 'Bunnings Warehouse', date: 'Tuesday 24 November', total: '128.50', category: 'Materials', job: 'Blocked drain · Paddington' } as const
const TELSTRA = { supplier: 'Telstra', date: 'Thu 19 Nov', total: '75.00', category: 'Phone', job: '' } as const
const TOTAL_LABEL = 'Total, including GST'

export function AddExpenseScreen({ navigation, route }: Props) {
  const styles = useStyles()
  const sample = route.params?.receipt === 'telstra' ? TELSTRA : SCANNED
  const [supplier, setSupplier] = useState<string>(sample.supplier)
  const [date, setDate] = useState<string>(sample.date)
  const [total, setTotal] = useState<string>(sample.total)
  const [category, setCategory] = useState<Category>(sample.category)
  const [job, setJob] = useState<string>(sample.job)
  const [saved, setSaved] = useState(false)
  const totalCents = Math.round(Number(total) * 100)
  const validTotal = Number.isSafeInteger(totalCents) && totalCents > 0
  const canSave = validTotal && !!supplier.trim() && !!date.trim()

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Add expense" leading="close" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {saved ? <Banner tone="positive" title="Expense saved in preview" /> : null}
          <Button
            label="Save expense"
            disabled={!canSave}
            accessibilityHint="Previews saving this expense"
            onPress={() => {
              Keyboard.dismiss()
              setSaved(true)
            }}
          />
        </ScreenFooter>
      }
    >
      <ScanFrame title="Receipt scanned" message="Check the details below" />
      <View>
        <FieldRow label="Supplier">
          <TextField accessibilityLabel="Supplier" value={supplier} onChangeText={setSupplier} />
        </FieldRow>
        <FieldRow label="Date">
          <TextField accessibilityLabel="Expense date" value={date} onChangeText={setDate} />
        </FieldRow>
        <FieldRow label={TOTAL_LABEL}>
          <AmountField
            accessibilityLabel={TOTAL_LABEL}
            value={total}
            onChangeText={(next) => {
              if (/^\d*(\.\d{0,2})?$/.test(next)) setTotal(next)
            }}
          />
        </FieldRow>
        <FieldRow
          label="GST you can claim"
          value={validTotal ? formatAUD(Math.round(totalCents / 11)) : '—'}
          valueTone="accent"
          note="Worked out for you"
          divider={false}
        />
      </View>
      <View style={styles.category}>
        <AppText variant="label" tone="muted">Category</AppText>
        <ChipGroup options={CATEGORIES} value={category} onChange={setCategory} accessibilityLabel="Expense category" />
      </View>
      <FieldRow label="Job (optional)" divider={false}>
        <TextField accessibilityLabel="Job, optional" value={job} onChangeText={setJob} />
      </FieldRow>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  category: { gap: t.space.s },
}))
