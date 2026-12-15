import React, { useCallback, useEffect, useState } from 'react'
import { AccessibilityInfo, Alert, Linking, View, useWindowDimensions } from 'react-native'
import { differenceInCalendarDays, format } from 'date-fns'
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
  StatusDot,
  StatusText,
  makeStyles,
  type StatusTone,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { ActionSheet } from '../../components/shared/ActionSheet'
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
  /** Returned by GET /invoices; null until the customer has signed. */
  signedAt?: string | null
}

export const INVOICE_STATUS_TONES: Record<InvoiceSummary['status'], StatusTone> = {
  PAID: 'positive',
  SENT: 'warning',
  DRAFT: 'neutral',
  OVERDUE: 'danger',
  VOID: 'neutral',
}

/**
 * Board words for an invoice status (Invoices.dc.html): "Overdue 3 days", "Awaiting payment",
 * "Paid", "Draft". Used by the list, this screen and Earnings so the same invoice reads the same.
 */
export function invoiceStatusDisplay(
  invoice: Pick<InvoiceSummary, 'status' | 'dueAt'>,
  now: Date = new Date(),
): { label: string; tone: StatusTone } {
  const tone = INVOICE_STATUS_TONES[invoice.status] ?? 'neutral'
  switch (invoice.status) {
    case 'OVERDUE': {
      const days = invoice.dueAt ? differenceInCalendarDays(now, new Date(invoice.dueAt)) : 0
      return { label: days > 0 ? `Overdue ${days} ${days === 1 ? 'day' : 'days'}` : 'Overdue', tone }
    }
    case 'SENT':
      return { label: 'Awaiting payment', tone }
    case 'PAID':
      return { label: 'Paid', tone }
    case 'DRAFT':
      return { label: 'Draft', tone }
    case 'VOID':
      return { label: 'Void', tone }
    default:
      return { label: String(invoice.status), tone: 'neutral' }
  }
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
  const [xeroConnected, setXeroConnected] = useState(false)
  const { isConnected } = useNetworkState()
  const offline = isConnected === false
  const { fontScale } = useWindowDimensions()

  const refresh = useCallback(async () => {
    const res = (await api.get('/invoices').catch(() => undefined)) as any
    const fresh = res?.data?.invoices?.find((item: InvoiceSummary) => item.id === route.params.invoice.id)
    if (fresh) setInvoice(fresh)
  }, [route.params.invoice.id])

  // The payment screen sits above this one: read the status again when we come back.
  useEffect(() => navigation.addListener('focus', refresh), [navigation, refresh])

  // "Syncs to Xero when paid" is only true when Xero is connected (GET /integrations/xero/status).
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const res = (await api.get('/integrations/xero/status')) as any
        if (alive) setXeroConnected(res?.data?.isConnected === true)
      } catch {
        // Unknown status: leave the Xero line hidden.
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [])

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
  const canCollect = unpaid && !cashQueued
  const canSign = canCollect && !invoice.signedAt
  const status = invoiceStatusDisplay(invoice)
  // Two buttons side by side need room; stack them at large text sizes.
  const stackActions = fontScale > 1.3

  const collectPayment = () =>
    navigation.navigate('Payment', { invoiceId: invoice.id, amountCents: invoice.totalCents })
  const getSignature = () =>
    navigation.navigate('Signature', { invoiceId: invoice.id, amountCents: invoice.totalCents })

  const rows = [
    ['Subtotal', formatAUD(invoice.subtotalCents)],
    ['GST (10%)', formatAUD(invoice.gstCents)],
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
          {canSign ? (
            <View style={[styles.actions, stackActions && styles.actionsStacked]}>
              <Button
                label="Get signature"
                size="lg"
                variant="secondary"
                accessibilityHint="Opens the signature pad for the customer"
                style={stackActions ? undefined : styles.signAction}
                onPress={getSignature}
              />
              <Button
                label="Collect payment"
                size="lg"
                style={stackActions ? undefined : styles.collectAction}
                onPress={collectPayment}
              />
            </View>
          ) : canCollect ? (
            <Button label="Collect payment" size="lg" onPress={collectPayment} />
          ) : null}
          <Button label="View PDF" size="lg" variant="secondary" loading={openingPdf} onPress={viewPdf} />
          {canCollect ? (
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
          {canCollect && offline ? (
            <AppText variant="caption" tone="muted" align="center">
              Connect to record a payment
            </AppText>
          ) : null}
        </ScreenFooter>
      }
    >
      <View style={styles.heading}>
        <AppText variant="navTitle">{invoice.invoiceNumber}</AppText>
        <StatusText label={status.label} tone={status.tone} />
      </View>
      <View>
        <HeroValue label="Total" value={formatAUD(invoice.totalCents)} />
        {unpaid && xeroConnected ? (
          <View style={styles.note}>
            <StatusDot tone="positive" />
            <AppText variant="caption" tone="muted">
              Syncs to Xero when paid
            </AppText>
          </View>
        ) : null}
      </View>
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
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: t.space.xs },
  actions: { flexDirection: 'row', gap: 10 },
  actionsStacked: { flexDirection: 'column', gap: t.space.sm },
  // Board: Get signature flex 1, Collect payment flex 1.2
  signAction: { flex: 1 },
  collectAction: { flex: 1.2 },
}))
