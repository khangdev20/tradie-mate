import React, { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { AmountSummary, AppText, Avatar, Banner, Button, Card, LineItem, ListRow, NavHeader, Screen, ScreenFooter, TextField } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import { calculateGST, formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'Quote'>
type QuoteItem = { name: string; detail?: string; cents: number }

const CUSTOMER = { name: 'Sarah Kowalski', location: 'Paddington · 4th job with you', job: 'Blocked drain, Kitchen' }
const ITEMS: QuoteItem[] = [
  { name: 'Call-out fee', detail: '1 × $90.00', cents: 9000 },
  { name: 'Labour', detail: '1.5 hrs × $95.00', cents: 14250 },
  { name: 'Estimated parts', detail: '1 × $27.50', cents: 2750 },
]

export function QuoteScreen({ navigation }: Props) {
  const styles = useStyles()
  const [items, setItems] = useState(ITEMS)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [preview, setPreview] = useState('')
  const { subtotal, gst, total } = calculateGST(items.reduce((sum, item) => sum + item.cents, 0))
  const itemCents = Math.round(Number(amount) * 100)
  const canAdd = !!name.trim() && /^\d+(\.\d{0,2})?$/.test(amount) && itemCents > 0

  function addItem() {
    if (!canAdd) return

    setItems((current) => [...current, { name: name.trim(), cents: itemCents }])
    setName('')
    setAmount('')
    setPreview('')
    setAdding(false)
    Keyboard.dismiss()
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="New quote" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {preview ? <Banner tone="positive" title={preview} /> : null}
          <View style={styles.actions}>
            <Button label="Save draft" variant="secondary" fullWidth={false} style={styles.action} onPress={() => setPreview('Draft saved in preview')} />
            <Button label="Send quote" fullWidth={false} style={styles.action} accessibilityHint="Previews sending this quote" onPress={() => setPreview('Quote sent in preview')} />
          </View>
        </ScreenFooter>
      }
    >
      <View style={styles.customer}>
        <AppText variant="label" tone="muted">Quote for</AppText>
        <ListRow title={CUSTOMER.name} subtitle={CUSTOMER.location} leading={<Avatar name={CUSTOMER.name} />} divider={false} />
        <AppText variant="headline">{CUSTOMER.job}</AppText>
      </View>
      <View>
        {items.map((item, index) => (
          <LineItem key={index} name={item.name} detail={item.detail} amount={formatAUD(item.cents)} />
        ))}
        {adding ? (
          <View style={styles.form}>
            <TextField label="Item name" accessibilityLabel="Quote item name" value={name} onChangeText={setName} />
            <TextField label="Amount before GST" accessibilityLabel="Quote item amount in dollars before GST" keyboardType="decimal-pad" maxLength={12} value={amount} onChangeText={setAmount} />
            <View style={styles.actions}>
              <Button label="Cancel" variant="secondary" size="sm" fullWidth={false} style={styles.action} onPress={() => setAdding(false)} />
              <Button label="Add item" size="sm" fullWidth={false} style={styles.action} disabled={!canAdd} onPress={addItem} />
            </View>
          </View>
        ) : (
          <Button label="Add item" icon="plus" variant="text" size="sm" onPress={() => setAdding(true)} />
        )}
      </View>
      <Card tone="soft">
        <AmountSummary
          lines={[
            { label: 'Subtotal', value: formatAUD(subtotal) },
            { label: 'GST (10%)', value: formatAUD(gst) },
          ]}
          total={formatAUD(total)}
          note="Valid for 14 days. Customer approves online, no account needed."
        />
      </Card>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.m },
  customer: { gap: t.space.xs },
  form: { gap: t.space.sm, paddingTop: t.space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  action: { flexGrow: 1 },
}))
