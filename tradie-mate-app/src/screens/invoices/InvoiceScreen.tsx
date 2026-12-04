import React, { useState } from 'react'
import { View, FlatList, ScrollView, Alert } from 'react-native'
import {
  useTheme,
  makeStyles,
  Screen,
  ScreenFooter,
  NavHeader,
  Card,
  Button,
  TextField,
  Chip,
  IconButton,
  KeyValue,
  SectionLabel,
  AppText,
} from '@tradiemate/ui-native'
import { calculateGST, formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useHaptics } from '@tradiemate/ui-native'
import { saveOfflineInvoice } from '../../offline/repositories/invoiceRepository'

interface LineItem {
  id: string
  description: string
  qty: number
  priceCents: number
}

const QUICK_CHIPS = [
  { label: 'Labour 1hr', price: 9500 },
  { label: 'Tap washer', price: 800 },
  { label: 'Pipe fitting', price: 2200 },
  { label: 'Call-out Fee', price: 6500 },
]

export function InvoiceScreen({ route, navigation }: any) {
  const { jobId } = route.params || {}
  const { colors } = useTheme()
  const styles = useStyles()
  const { isConnected } = useNetworkState()
  const { addToQueue } = useOfflineQueue()
  const { triggerLight } = useHaptics()

  const [items, setItems] = useState<LineItem[]>([
    { id: '1', description: 'Labour 1hr', qty: 1, priceCents: 9500 },
    { id: '2', description: 'Tap washer', qty: 2, priceCents: 800 },
  ])

  const [customDesc, setCustomDesc] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [loading, setLoading] = useState(false)

  const subtotal = items.reduce((sum, item) => sum + item.priceCents * item.qty, 0)
  const { gst, total } = calculateGST(subtotal)

  const adjustQty = (id: string, delta: number) => {
    triggerLight()
    setItems(prevItems =>
      prevItems
        .map(item => {
          if (item.id === id) {
            const nextQty = item.qty + delta
            return { ...item, qty: nextQty < 1 ? 1 : nextQty }
          }
          return item
        })
    )
  }

  const addItem = (label: string, price: number) => {
    triggerLight()
    // If chip already in items, increment qty
    const existing = items.find(item => item.description === label)
    if (existing) {
      adjustQty(existing.id, 1)
    } else {
      setItems([...items, { id: Math.random().toString(), description: label, qty: 1, priceCents: price }])
    }
  }

  const handleAddCustom = () => {
    if (!customDesc.trim() || !customPrice.trim()) return
    const priceFloat = parseFloat(customPrice)
    if (isNaN(priceFloat)) return

    const priceCents = Math.round(priceFloat * 100)
    setItems([...items, { id: Math.random().toString(), description: customDesc.trim(), qty: 1, priceCents }])

    setCustomDesc('')
    setCustomPrice('')
    setShowCustomForm(false)
  }

  const removeItem = (id: string) => {
    triggerLight()
    setItems(items.filter(item => item.id !== id))
  }

  const handleGenerateInvoice = async () => {
    if (items.length === 0) {
      Alert.alert('No items', 'Please add at least one line item to generate the invoice.')
      return
    }

    const invoicePayload = {
      jobId,
      items: items.map(item => ({
        description: item.description,
        quantity: item.qty,
        unitPriceCents: item.priceCents
      }))
    }

    // Offline Save
    if (!isConnected) {
      const saved = await saveOfflineInvoice({
        jobId,
        items: items.map((item) => ({
          description: item.description,
          qty: item.qty,
          unitPriceCents: item.priceCents,
        })),
      })
      if (!addToQueue('CREATE_INVOICE', { ...invoicePayload, invoiceId: saved.localId })) {
        Alert.alert('Invoice not saved', 'Open your organisation profile before saving an invoice offline.')
        return
      }

      Alert.alert(
        'Offline Mode',
        'Invoice creation has been queued offline. Proceeding to client signature.',
        [
          {
            text: 'Capture Signature',
            onPress: () => navigation.navigate('Signature', { invoiceId: saved.localId, amountCents: saved.totalCents })
          }
        ]
      )
      return
    }

    try {
      setLoading(true)
      const res = await api.post('/invoices', invoicePayload, { headers: { 'Idempotency-Key': `invoice:${jobId}` } }) as any
      if (res && res.success) {
        navigation.navigate('Signature', { invoiceId: res.data.id, amountCents: res.data.totalCents })
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error.message || 'Unable to create invoice.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Screen
      header={<NavHeader title="Invoice Builder" onLeadingPress={() => navigation.goBack()} />}
      footer={
        <ScreenFooter>
          <Button
            label={`Generate Invoice · ${formatAUD(total)}`}
            onPress={handleGenerateInvoice}
            variant="primary"
            size="lg"
            loading={loading}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.listContainer}>
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <AppText variant="bodyStrong">{item.description}</AppText>
                <AppText variant="caption" tone="muted" style={styles.itemSubtext}>
                  {formatAUD(item.priceCents)} each
                </AppText>
              </View>

              {/* Large quantity selector buttons */}
              <View style={styles.qtyContainer}>
                <IconButton
                  icon="minus"
                  accessibilityLabel="Decrease quantity"
                  appearance="soft"
                  onPress={() => adjustQty(item.id, -1)}
                />
                <AppText variant="bodyStrong" style={styles.qtyText}>{item.qty}</AppText>
                <IconButton
                  icon="plus"
                  accessibilityLabel="Increase quantity"
                  appearance="soft"
                  onPress={() => adjustQty(item.id, 1)}
                />
              </View>

              <AppText variant="bodyStrong" style={styles.itemTotal}>{formatAUD(item.priceCents * item.qty)}</AppText>
              <IconButton
                icon="trash"
                accessibilityLabel="Remove item"
                color={colors.dangerText}
                onPress={() => removeItem(item.id)}
              />
            </View>
          )}
          ListFooterComponent={
            showCustomForm ? (
              <Card tone="surface" padding="md" style={styles.customForm}>
                <TextField
                  label="Description"
                  placeholder="e.g. Copper elbows"
                  value={customDesc}
                  onChangeText={setCustomDesc}
                  containerStyle={styles.fieldGap}
                />
                <TextField
                  label="Price ($)"
                  placeholder="e.g. 15.50"
                  value={customPrice}
                  onChangeText={customPrice => setCustomPrice(customPrice)}
                  keyboardType="numeric"
                />
                <View style={styles.customFormActions}>
                  <Button label="Cancel" variant="secondary" size="sm" fullWidth={false} onPress={() => setShowCustomForm(false)} />
                  <Button label="Add" variant="primary" size="sm" fullWidth={false} onPress={handleAddCustom} />
                </View>
              </Card>
            ) : (
              <Button
                label="Add Custom Line Item"
                icon="plus"
                variant="text"
                size="sm"
                style={styles.addItemButton}
                onPress={() => setShowCustomForm(true)}
              />
            )
          }
        />
      </View>

      {/* Reusable Item Chips */}
      <View style={styles.chipsRow}>
        <SectionLabel label="Materials & Presets" style={styles.sectionHeading} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollChips}>
          {QUICK_CHIPS.map((chip, idx) => (
            <Chip
              key={idx}
              label={chip.label}
              onPress={() => addItem(chip.label, chip.price)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Invoice Summary */}
      <Card tone="surface" padding="lg" style={styles.summaryContainer}>
        <KeyValue label="Subtotal" value={formatAUD(subtotal)} />
        <KeyValue label="GST (10%)" value={formatAUD(gst)} />
        <AppText variant="caption" tone="warning" style={styles.gstTag}>GST FREE FOR APPRENTICES?</AppText>
        <KeyValue label="TOTAL" value={formatAUD(total)} strong valueTone="accent" divider={false} />
      </Card>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  listContainer: {
    flex: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: t.space.s,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
    gap: t.space.s,
  },
  itemInfo: {
    flex: 1,
  },
  itemSubtext: {
    marginTop: 2,
  },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyText: {
    paddingHorizontal: 8,
  },
  itemTotal: {
    minWidth: 60,
    textAlign: 'right',
  },
  addItemButton: {
    marginTop: t.space.sm,
    alignSelf: 'center',
  },
  customForm: {
    marginTop: t.space.sm,
  },
  fieldGap: {
    marginBottom: t.space.m,
  },
  customFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: t.space.sm,
    gap: t.space.s,
  },
  sectionHeading: {
    marginBottom: t.space.s,
  },
  chipsRow: {
    marginVertical: t.space.m,
  },
  scrollChips: {
    paddingVertical: 4,
    gap: t.space.s,
  },
  summaryContainer: {
    marginBottom: t.space.l,
  },
  gstTag: {
    marginBottom: t.space.s,
  },
}))