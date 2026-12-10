import React, { useCallback, useEffect, useState } from 'react'
import { AccessibilityInfo, Alert, Linking, View } from 'react-native'
import { format } from 'date-fns'
import {
  AppText,
  Banner,
  Button,
  HeroValue,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  StatusText,
  makeStyles,
  type StatusTone,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { statusLabel } from '../../utils/statusLabel'
import { formatAUD } from '../../utils/gst'

export interface InvoiceSummary {
  id: string
  invoiceNumber: string
  status: 'DRAFT' | 'SENT' | 'PAID' | 'VOID' | 'OVERDUE'
  subtotalCents: number
  gstCents: number
  totalCents: number
  jobId: string | null
  createdAt: string
  dueAt: string | null
  paidAt: string | null
}

export const INVOICE_STATUS_TONES: Record<InvoiceSummary['status'], StatusTone> = {
  PAID: 'positive',
  SENT: 'warning',
  DRAFT: 'neutral',
  OVERDUE: 'danger',
  VOID: 'neutral',
}

const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')

type ManualMethod = 'CASH' | 'BANK_TRANSFER'
const METHOD_WORDS: Record<ManualMethod, string> = { CASH: 'cash', BANK_TRANSFER: 'bank transfer' }

export function InvoiceDetailScreen({ navigation, route }: any) {
  const styles = useStyles()
  const { queue } = useOfflineQueue()
  const [invoice, setInvoice] = useState<InvoiceSummary>(route.params.invoice)
  const [openingPdf, setOpeningPdf] = useState(false)
  const [choosingMethod, setChoosingMethod] = useState(false)
  const [markingPaid, setMarkingPaid] = useState(false)
  const { isConnected } = useNetworkState()
  const offline = isConnected === false

  const refresh = useCallback(async () => {
    const res = (await api.get('/invoices').catch(() => undefined)) as any
    const fresh = res?.data?.invoices?.find((item: InvoiceSummary) => item.id === route.params.invoice.id)
    if (fresh) setInvoice(fresh)
  }, [route.params.invoice.id])

  // The payment screen sits above this one: read the status again when we come back.
  useEffect(() => navigation.addListener('focus', refresh), [navigation, refresh])

  const markPaid = async (method: ManualMethod) => {
    setMarkingPaid(true)
    try {
      const res = (await api.patch(`/invoices/${invoice.id}/paid`, { paymentMethod: method })) as any
      setInvoice((current) => ({ ...current, status: res.data.status }))
      if (res.data.alreadyPaid) Alert.alert('Already paid', 'This invoice was already paid.')
      else AccessibilityInfo.announceForAccessibility(`${invoice.invoiceNumber} marked as paid.`)
      await refresh()
    } catch (err: any) {
      const msg = err?.message || 'Please try again.'
      AccessibilityInfo.announceForAccessibility(`Couldn’t mark as paid. ${msg}`)
      Alert.alert('Couldn’t mark as paid', msg)
    } finally {
      setMarkingPaid(false)
    }
  }

  const confirmMarkPaid = (method: ManualMethod) => {
    setChoosingMethod(false)
    Alert.alert(
      'Mark as paid?',
      `Mark ${invoice.invoiceNumber} (${formatAUD(invoice.totalCents)}) as paid by ${METHOD_WORDS[method]}? You can’t undo this in the app.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark as paid', onPress: () => markPaid(method) },
      ],
    )
  }

  const viewPdf = async () => {
    setOpeningPdf(true)
    try {
      const res = (await api.get(`/invoices/${invoice.id}/pdf`)) as any
      const url: string = res.data.pdfUrl ?? ''
      // Without file storage the server answers with a file:// path that is not on this phone.
      if (!/^https?:/.test(url)) throw new Error('The PDF is not available yet.')
      await Linking.openURL(url)
    } catch (error) {
      Alert.alert('Could not open the PDF', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setOpeningPdf(false)
    }
  }

  const cashQueued = queue.some(
    (item) => item.action === 'RECORD_CASH_PAYMENT' && item.payload.invoiceId === invoice.id,
  )
  const unpaid = invoice.status !== 'PAID' && invoice.status !== 'VOID'

  const rows = [
    ['Subtotal', formatAUD(invoice.subtotalCents)],
    ['GST', formatAUD(invoice.gstCents)],
    ['Created', day(invoice.createdAt)],
    ...(invoice.dueAt ? [['Due', day(invoice.dueAt)]] : []),
    ...(invoice.paidAt ? [['Paid on', day(invoice.paidAt)]] : []),
  ]

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Invoice" onLeadingPress={() => navigation.goBack()} />}
      footer={
        <ScreenFooter divider>
          {unpaid && !cashQueued ? (
            <Button
              label="Take payment"
              size="lg"
              onPress={() => navigation.navigate('Payment', { invoiceId: invoice.id, amountCents: invoice.totalCents })}
            />
          ) : null}
          <Button label="View PDF" size="lg" variant="secondary" loading={openingPdf} onPress={viewPdf} />
          {unpaid && !cashQueued ? (
            <Button
              label="Mark as paid"
              variant="text"
              size="md"
              accessibilityLabel={`Mark ${invoice.invoiceNumber} as paid`}
              accessibilityHint={offline ? 'Connect to record a payment' : 'Records cash or a bank transfer'}
              disabled={offline}
              loading={markingPaid}
              onPress={() => setChoosingMethod(true)}
            />
          ) : null}
          {unpaid && !cashQueued && offline ? (
            <AppText variant="caption" tone="muted" align="center">
              Connect to record a payment
            </AppText>
          ) : null}
        </ScreenFooter>
      }
    >
      <View style={styles.heading}>
        <AppText variant="navTitle">{invoice.invoiceNumber}</AppText>
        <StatusText label={statusLabel(invoice.status)} tone={INVOICE_STATUS_TONES[invoice.status] ?? 'neutral'} />
      </View>
      <HeroValue label="Total" value={formatAUD(invoice.totalCents)} />
      {unpaid && cashQueued ? (
        <Banner title="Cash payment queued" message="It will be recorded when you are back online." />
      ) : null}
      <ListGroup>
        {rows.map(([title, value], i) => (
          <View key={title} accessible accessibilityLabel={`${title}, ${value}`}>
            <ListRow title={title} value={value} divider={i < rows.length - 1} />
          </View>
        ))}
      </ListGroup>
      <ActionSheet
        visible={choosingMethod}
        title="How was it paid?"
        options={[
          { label: 'Cash', onPress: () => confirmMarkPaid('CASH') },
          { label: 'Bank transfer', onPress: () => confirmMarkPaid('BANK_TRANSFER') },
        ]}
        onClose={() => setChoosingMethod(false)}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space.sm },
}))
