import React, { useState, useEffect, useCallback } from 'react'
import { View, FlatList, RefreshControl, ActivityIndicator } from 'react-native'
import {
  useTheme,
  makeStyles,
  LargeTitle,
  StatStrip,
  ListRow,
  StatusText,
  EmptyState,
  AppText,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { format } from 'date-fns'
import { statusLabel } from '../../utils/statusLabel'
import { INVOICE_STATUS_TONES, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'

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
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true)
      const res = await api.get('/invoices') as any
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

  // Statuses change on the payment screens, so read again on the way back (quietly).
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

  const renderInvoice = ({ item, index }: { item: Invoice; index: number }) => {
    const lines = [format(new Date(item.createdAt), 'd MMM yyyy')]
    if (item.dueAt && item.status !== 'PAID') lines.push(`Due ${format(new Date(item.dueAt), 'd MMM yyyy')}`)
    if (item.paidAt) lines.push(`Paid ${format(new Date(item.paidAt), 'd MMM yyyy')}`)
    return (
      <ListRow
        size="lg"
        divider={index < invoices.length - 1}
        title={item.invoiceNumber}
        subtitle={lines.join('\n')}
        trailing={
          <View style={styles.cardRight}>
            <AppText variant="bodyStrong">{formatAUD(item.totalCents)}</AppText>
            <StatusText label={statusLabel(item.status)} tone={INVOICE_STATUS_TONES[item.status] ?? 'neutral'} size="sm" />
          </View>
        }
        chevron
        onPress={() => handlePressInvoice(item)}
      />
    )
  }

  const totalPaid = invoices
    .filter(inv => inv.status === 'PAID')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const totalPending = invoices
    .filter(inv => inv.status === 'SENT' || inv.status === 'DRAFT' || inv.status === 'OVERDUE')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  return (
    <View style={styles.container}>
      <View style={styles.headerPad}>
        <LargeTitle title="Invoices" />
      </View>

      {/* Summary strip */}
      <StatStrip
        style={styles.summary}
        items={[
          { value: formatAUD(totalPaid), label: 'Collected' },
          { value: formatAUD(totalPending), label: 'Pending' },
          { value: String(invoices.length), label: 'Total' },
        ]}
      />

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={invoices}
          keyExtractor={item => item.id}
          renderItem={renderInvoice}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt"
              title="No invoices yet"
              message="Create your first invoice after completing a job."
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
  },
  summary: {
    marginBottom: t.space.sm,
    paddingHorizontal: t.size.screenPadding,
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
    gap: 6,
  },
}))