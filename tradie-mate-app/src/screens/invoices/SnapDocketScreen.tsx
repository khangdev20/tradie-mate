import React, { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { AmountField, AppText, Banner, Button, ChipGroup, FieldRow, NavHeader, ScanFrame, Screen, ScreenFooter, TextField } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'SnapDocket'>
type RecordKind = 'invoice' | 'paid' | 'quote'

const SCAN = { customer: 'J. Nguyen', phone: '0412 345 678', date: '12 November', total: '286.00' }
const SAVE_OPTIONS: { value: RecordKind; label: string }[] = [
  { value: 'invoice', label: 'Unpaid invoice' },
  { value: 'paid', label: 'Paid' },
  { value: 'quote', label: 'Quote' },
]
const SAVE_LABELS: Record<RecordKind, { button: string; preview: string }> = {
  invoice: { button: 'Create invoice', preview: 'Unpaid invoice created in preview' },
  paid: { button: 'Create paid invoice', preview: 'Paid invoice created in preview' },
  quote: { button: 'Create quote', preview: 'Quote created in preview' },
}
const TOTAL_LABEL = 'Total, including GST · check this'

export function SnapDocketScreen({ navigation }: Props) {
  const styles = useStyles()
  const [customer, setCustomer] = useState(SCAN.customer)
  const [phone, setPhone] = useState(SCAN.phone)
  const [date, setDate] = useState(SCAN.date)
  const [total, setTotal] = useState(SCAN.total)
  const [kind, setKind] = useState<RecordKind>('invoice')
  const [preview, setPreview] = useState('')
  const totalCents = Math.round(Number(total) * 100)
  const validTotal = Number.isSafeInteger(totalCents) && totalCents > 0
  const canSave = validTotal && !!customer.trim() && !!date.trim()

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Snap a docket" leading="close" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {preview ? <Banner tone="positive" title={preview} /> : null}
          <Button
            label={SAVE_LABELS[kind].button}
            disabled={!canSave}
            accessibilityHint="Previews saving this scanned docket"
            onPress={() => {
              Keyboard.dismiss()
              setPreview(SAVE_LABELS[kind].preview)
            }}
          />
        </ScreenFooter>
      }
    >
      <ScanFrame title="Docket scanned" message="Original photo saved. Check the details." />
      <View>
        <FieldRow label="Customer">
          <TextField accessibilityLabel="Customer name" value={customer} onChangeText={setCustomer} />
        </FieldRow>
        <FieldRow label="Phone">
          <TextField accessibilityLabel="Customer phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </FieldRow>
        <FieldRow label="Job date">
          <TextField accessibilityLabel="Job date" value={date} onChangeText={setDate} />
        </FieldRow>
        <FieldRow label={TOTAL_LABEL} highlight>
          <AmountField
            accessibilityLabel="Total including GST, please check"
            value={total}
            onChangeText={(next) => {
              if (/^\d*(\.\d{0,2})?$/.test(next)) setTotal(next)
            }}
          />
        </FieldRow>
        <FieldRow label="GST" value={validTotal ? formatAUD(Math.round(totalCents / 11)) : '—'} valueTone="accent" note="Worked out for you" divider={false} />
      </View>
      <View style={styles.saveAs}>
        <AppText variant="label" tone="muted">Save as</AppText>
        <ChipGroup
          options={SAVE_OPTIONS}
          value={kind}
          onChange={(next) => {
            setKind(next)
            setPreview('')
          }}
          accessibilityLabel="Save docket as"
        />
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  saveAs: { gap: t.space.s },
}))
