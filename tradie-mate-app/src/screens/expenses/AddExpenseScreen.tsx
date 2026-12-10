import React, { useRef, useState } from 'react'
import { AccessibilityInfo, Pressable, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format } from 'date-fns'
import {
  AmountField,
  AppText,
  Button,
  CheckCircle,
  NavHeader,
  Screen,
  TextField,
  makeStyles,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { DateTimeField } from '../../components/shared/DateTimeField'
import { estimateGstFromTotal, formatAUD, parseAmountToCents } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'AddExpense'>

const newKey = () => `expense-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

/**
 * Add an expense (ADR-0047 / ADR-0050). The app sends the GST-inclusive total and an explicit
 * GST choice; Core works out and stores the GST. Offline saving is blocked, never queued.
 */
export function AddExpenseScreen({ navigation }: Props) {
  const styles = useStyles()
  const { isConnected } = useNetworkState()
  const [supplier, setSupplier] = useState('')
  const [spentOn, setSpentOn] = useState(() => new Date())
  const [amount, setAmount] = useState('')
  const [gstClaimable, setGstClaimable] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<{ supplier?: string; amount?: string; gst?: string; form?: string }>({})
  const [saving, setSaving] = useState(false)
  // One key per submission: a retry after a failed request reuses it, so Core never saves twice.
  const key = useRef<string | null>(null)

  const amountCents = parseAmountToCents(amount)
  const estimate = gstClaimable && amountCents ? estimateGstFromTotal(amountCents) : null

  const save = async () => {
    const next: typeof errors = {}
    if (!supplier.trim()) next.supplier = 'Enter the supplier.'
    if (!amountCents || amountCents <= 0) next.amount = 'Enter an amount above $0.'
    if (gstClaimable === null) next.gst = 'Choose whether GST can be claimed.'
    if (!next.supplier && !next.amount && !next.gst && isConnected === false) {
      next.form = 'You’re offline. Connect to save this expense.'
    }
    setErrors(next)
    const problem = next.form ?? next.supplier ?? next.amount ?? next.gst
    if (problem) {
      AccessibilityInfo.announceForAccessibility(problem)
      return
    }

    key.current ??= newKey()
    setSaving(true)
    try {
      await api.post(
        '/earnings/expenses',
        { supplier: supplier.trim(), spentOn: format(spentOn, 'yyyy-MM-dd'), amountCents, gstClaimable },
        { headers: { 'Idempotency-Key': key.current } },
      )
      key.current = null
      AccessibilityInfo.announceForAccessibility('Expense saved.')
      navigation.goBack()
    } catch (err: any) {
      const message = `Couldn’t save this expense. ${err?.message || 'Check your connection and try again.'}`
      setErrors({ form: message })
      AccessibilityInfo.announceForAccessibility(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen
      contentStyle={styles.content}
      header={<NavHeader title="Add expense" leading="close" onLeadingPress={navigation.goBack} />}
      footer={
        <View style={styles.footer}>
          {errors.form ? (
            <AppText variant="label" tone="danger" accessibilityLiveRegion="polite">
              {errors.form}
            </AppText>
          ) : null}
          <Button label="Save expense" size="lg" fullWidth loading={saving} onPress={save} />
        </View>
      }
    >
      <TextField
        label="Supplier"
        placeholder="e.g. Bunnings"
        value={supplier}
        onChangeText={setSupplier}
        error={errors.supplier}
        autoCapitalize="words"
        returnKeyType="next"
        maxLength={200}
      />

      <DateTimeField label="Date" mode="date" value={spentOn} onChange={setSpentOn} />

      <View>
        <AmountField
          value={amount}
          onChangeText={setAmount}
          accessibilityLabel="Amount including GST"
          caption="Amount including GST"
        />
        {errors.amount ? (
          <AppText variant="label" tone="danger">
            {errors.amount}
          </AppText>
        ) : null}
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="GST" style={styles.group}>
        <AppText variant="bodyStrong" accessibilityRole="header">
          GST
        </AppText>
        <GstOption label="GST can be claimed" checked={gstClaimable === true} onPress={() => setGstClaimable(true)} />
        <GstOption label="No GST to claim" checked={gstClaimable === false} onPress={() => setGstClaimable(false)} />
        {errors.gst ? (
          <AppText variant="label" tone="danger">
            {errors.gst}
          </AppText>
        ) : null}
        {estimate !== null ? (
          <AppText variant="label" tone="muted">
            {`Estimated GST (guide only): ${formatAUD(estimate)}`}
          </AppText>
        ) : null}
      </View>
    </Screen>
  )
}

function GstOption({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      accessibilityHint={checked ? undefined : 'Required. Choose one.'}
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
    >
      <CheckCircle checked={checked} />
      <AppText variant="body">{label}</AppText>
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.l },
  footer: { gap: t.space.s },
  group: { gap: t.space.xs },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space.m, minHeight: 48 },
  pressed: { opacity: 0.6 },
}))
