import React, { useEffect, useState } from 'react'
import { Alert, Linking, View } from 'react-native'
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

export function InvoiceDetailScreen({ navigation, route }: any) {
  const styles = useStyles()
  const { queue } = useOfflineQueue()
  const [invoice, setInvoice] = useState<InvoiceSummary>(route.params.invoice)
  const [openingPdf, setOpeningPdf] = useState(false)

  // The payment screen sits above this one: read the status again when we come back.
  useEffect(
    () =>
      navigation.addListener('focus', async () => {
        const res = (await api.get('/invoices').catch(() => undefined)) as any
        const fresh = res?.data?.invoices?.find((item: InvoiceSummary) => item.id === route.params.invoice.id)
        if (fresh) setInvoice(fresh)
      }),
    [navigation, route.params.invoice.id],
  )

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
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space.sm },
}))
