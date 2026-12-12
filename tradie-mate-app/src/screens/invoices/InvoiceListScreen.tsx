import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { format } from 'date-fns'
import {
  AppText,
  EmptyState,
  LargeTitle,
  ListRow,
  SegmentedControl,
  StatStrip,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { statusLabel } from '../../utils/statusLabel'
import { INVOICE_STATUS_TONES, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'

type InvoiceTab = 'unpaid' | 'paid' | 'drafts'

const INVOICE_SEGMENTS: Array<{ value: InvoiceTab; label: string }> = [
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'paid', label: 'Paid' },
  { value: 'drafts', label: 'Drafts' },
]

function formatAUD(cents: number) {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(cents / 100)
}

export function InvoiceListScreen({ navigation }: any) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<InvoiceTab>('unpaid')

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true)
      const res = (await api.get('/invoices')) as any
      if (res && res.success) {
        setInvoices(res.data.invoices || [])
      }
    } catch (err) {
      console.warn('Failed to load invoices:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadInvoices()
  }, [loadInvoices])

  useEffect(
    () =>
      navigation.addListener?.('focus', async () => {
        const res = (await api.get('/invoices').catch(() => undefined)) as any
        if (res?.success) setInvoices(res.data.invoices || [])
      }),
    [navigation],
  )

  const onRefresh = () => {
    setRefreshing(true)
    loadInvoices()
  }

  const handlePressInvoice = (invoice: Invoice) => {
    navigation.navigate('InvoiceDetail', { invoice })
  }

  const totalToCollect = invoices
    .filter((inv) => inv.status === 'SENT' || inv.status === 'OVERDUE' || inv.status === 'DRAFT')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const totalPaid = invoices
    .filter((inv) => inv.status === 'PAID')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const filteredInvoices = invoices.filter((inv) => {
    if (tab === 'paid') return inv.status === 'PAID'
    if (tab === 'drafts') return inv.status === 'DRAFT'
    return inv.status === 'SENT' || inv.status === 'OVERDUE'
  })

  const renderInvoice = ({ item, index }: { item: Invoice; index: number }) => {
    const lines = [format(new Date(item.createdAt), 'd MMM yyyy')]
    if (item.dueAt && item.status !== 'PAID') lines.push(`Due ${format(new Date(item.dueAt), 'd MMM yyyy')}`)
    if (item.paidAt) lines.push(`Paid ${format(new Date(item.paidAt), 'd MMM yyyy')}`)
    return (
      <ListRow
        size="lg"
        divider={index < filteredInvoices.length - 1}
        title={item.invoiceNumber}
        subtitle={lines.join(' · ')}
        trailing={
          <View style={styles.cardRight}>
            <AppText variant="navTitle" tabular>
              {formatAUD(item.totalCents)}
            </AppText>
            <StatusText
              label={statusLabel(item.status)}
              tone={INVOICE_STATUS_TONES[item.status] ?? 'neutral'}
              size="sm"
            />
          </View>
        }
        onPress={() => handlePressInvoice(item)}
      />
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerPad}>
        <LargeTitle title="Invoices" />
      </View>

      <StatStrip
        style={styles.summary}
        items={[
          { value: formatAUD(totalToCollect), label: 'To collect' },
          { value: formatAUD(totalPaid), label: 'Paid' },
        ]}
      />

      <View style={styles.segmentWrap}>
        <SegmentedControl
          accessibilityLabel="Invoice filter"
          options={INVOICE_SEGMENTS}
          value={tab}
          onChange={setTab}
        />
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={filteredInvoices}
          keyExtractor={(item) => item.id}
          renderItem={renderInvoice}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt"
              title={
                tab === 'unpaid'
                  ? 'No unpaid invoices'
                  : tab === 'paid'
                    ? 'No paid invoices yet'
                    : 'No draft invoices'
              }
              message="Create an invoice after completing a job."
            />
          }
        />
      )}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  headerPad: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.s,
  },
  summary: {
    marginTop: t.space.s,
    paddingHorizontal: t.size.screenPadding,
  },
  segmentWrap: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.m,
    marginBottom: t.space.s,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: 40,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
}))
