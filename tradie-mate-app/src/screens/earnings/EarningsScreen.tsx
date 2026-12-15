import React, { useCallback, useEffect, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, RefreshControl, View } from 'react-native'
import { format } from 'date-fns'
import {
  AppText,
  Button,
  Card,
  HeroValue,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  SectionLabel,
  SegmentedControl,
  StatStrip,
  StatusText,
  makeStyles,
  useTheme,
  type StatusTone,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { formatAUD } from '../../utils/gst'
import { invoiceStatusDisplay, type InvoiceSummary } from '../invoices/InvoiceDetailScreen'

type Period = 'week' | 'month' | 'year'

interface EarningsData {
  period: Period
  totalEarned: number
  jobsCount: number
  avgJobValue: number
  pendingPayout: number
  chartData: { label: string; amount: number }[]
}

interface PayoutItem {
  id: string
  amountCents: number
  currency?: string
  status: string
  createdAt: string
  expectedArrivalAt?: string | null
  paidAt?: string | null
}

const PERIOD_OPTIONS: Array<{ value: Period; label: string }> = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

const HERO_LABELS: Record<Period, string> = {
  week: 'Earned this week, incl. GST',
  month: 'Earned this month, incl. GST',
  year: 'Earned this year, incl. GST',
}

const PAYOUT_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  processing: { label: 'Processing', tone: 'warning' },
  paid: { label: 'Paid', tone: 'positive' },
  failed: { label: 'Failed', tone: 'danger' },
}

const payoutStatus = (raw: string): { label: string; tone: StatusTone } =>
  PAYOUT_STATUS[raw.toLowerCase()] ?? { label: raw, tone: 'neutral' }

const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')

/** Board "Recent" shows three rows. */
const RECENT_COUNT = 3

/** Newest paid or still-unpaid issued invoices (drafts and voids are not money in or owed). */
function recentInvoices(list: InvoiceSummary[]): InvoiceSummary[] {
  const when = (inv: InvoiceSummary) => new Date(inv.status === 'PAID' && inv.paidAt ? inv.paidAt : inv.createdAt).getTime()
  return list
    .filter((inv) => inv.status === 'PAID' || inv.status === 'SENT' || inv.status === 'OVERDUE')
    .sort((a, b) => when(b) - when(a))
    .slice(0, RECENT_COUNT)
}

export function EarningsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const role = useActiveRole()
  const ownerAllowed = role === 'owner' || role === null
  const [period, setPeriod] = useState<Period>('month')
  const [data, setData] = useState<EarningsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payouts, setPayouts] = useState<PayoutItem[]>([])
  const [payoutsState, setPayoutsState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')
  const [recent, setRecent] = useState<InvoiceSummary[]>([])

  const fetchStats = useCallback(async (p: Period) => {
    try {
      const res = await api.get(`/earnings/stats?period=${p}`)
      setData(res.data)
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to load earnings.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  const fetchPayouts = useCallback(async (announceOnError = false) => {
    setPayoutsState('loading')
    try {
      const res = (await api.get('/earnings/payouts')) as any
      const list = Array.isArray(res?.data?.payouts) ? res.data.payouts : []
      setPayouts(list)
      setPayoutsState('ready')
    } catch (err: any) {
      if (err?.status === 403) {
        setPayoutsState('forbidden')
      } else {
        setPayoutsState('error')
        if (announceOnError) {
          AccessibilityInfo.announceForAccessibility('Couldn’t load payouts.')
        }
      }
    }
  }, [])

  // Recent (board): GET /invoices, newest first. Hidden when it fails or there is nothing yet.
  const fetchRecent = useCallback(async () => {
    try {
      const res = (await api.get('/invoices?limit=25')) as any
      const list = res?.data?.invoices
      setRecent(Array.isArray(list) ? recentInvoices(list) : [])
    } catch {
      setRecent([])
    }
  }, [])

  useEffect(() => {
    fetchStats(period)
  }, [period, fetchStats])

  useEffect(() => {
    fetchRecent()
  }, [fetchRecent])

  useEffect(() => {
    if (ownerAllowed) fetchPayouts()
  }, [ownerAllowed, fetchPayouts])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchStats(period)
    fetchRecent()
    if (ownerAllowed) fetchPayouts()
  }, [period, fetchStats, fetchRecent, ownerAllowed, fetchPayouts])

  const requestPayout = useCallback(async () => {
    Alert.alert(
      'Request Payout',
      'Request an instant payout of your available balance?\n\nInstant transfer fee may apply.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Payout',
          style: 'default',
          onPress: async () => {
            try {
              setPayoutLoading(true)
              const res = await api.post('/earnings/payouts')
              const payout = res.data
              Alert.alert('Payout Requested', `${formatAUD(payout.amount)} payout is processing.`)
              fetchStats(period)
              if (ownerAllowed) fetchPayouts()
            } catch (err: any) {
              Alert.alert('Payout Failed', err?.message || err?.response?.data?.error?.message || 'Failed to request payout.')
            } finally {
              setPayoutLoading(false)
            }
          },
        },
      ],
    )
  }, [period, fetchStats, ownerAllowed, fetchPayouts])

  const header = <NavHeader title="Earnings" onLeadingPress={() => navigation.goBack()} />

  if (loading) {
    return (
      <Screen header={header}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} accessibilityLabel="Loading earnings" />
        </View>
      </Screen>
    )
  }

  const chartData = data?.chartData ?? []
  const chartMax = Math.max(1, ...chartData.map((d) => d.amount))
  const crowded = chartData.length > 14
  const barGap = chartData.length > 14 ? 3 : chartData.length > 8 ? 6 : chartData.length > 5 ? 14 : 20
  const lastNonZero = chartData.reduce((acc, item, idx) => (item.amount > 0 ? idx : acc), chartData.length - 1)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={header}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      <SegmentedControl options={PERIOD_OPTIONS} value={period} onChange={setPeriod} accessibilityLabel="Earnings period" />

      <HeroValue label={HERO_LABELS[period]} value={formatAUD(data?.totalEarned ?? 0)} size="display" />

      {chartData.length > 0 ? (
        <View>
          <View style={[styles.chartBars, { gap: barGap }]}>
            {chartData.map((item, index) => {
              const barHeight = item.amount === 0 ? 2 : Math.max(4, Math.round((item.amount / chartMax) * 84))
              const barColor =
                item.amount === 0
                  ? colors.chartBarEmpty
                  : index === lastNonZero
                    ? colors.chartBarActive
                    : colors.chartBar
              return (
                <View
                  key={`${item.label}-${index}`}
                  style={styles.barSlot}
                  accessible
                  accessibilityLabel={`${item.label}, ${formatAUD(item.amount)}`}
                >
                  <View
                    style={[
                      styles.bar,
                      item.amount === 0 && styles.barEmpty,
                      { height: barHeight, backgroundColor: barColor },
                    ]}
                  />
                </View>
              )
            })}
          </View>
          <View style={styles.baseline} testID="earnings-chart-baseline" />
          <View style={[styles.chartLabels, { gap: barGap }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {chartData.map((item, index) => {
              const labelled = !crowded || index === 0 || (index + 1) % 5 === 0
              return (
                <AppText
                  key={`${item.label}-${index}`}
                  variant="micro"
                  tone="subtle"
                  weight="400"
                  align="center"
                  numberOfLines={1}
                  style={[styles.barLabel, crowded && styles.barLabelWide]}
                >
                  {labelled ? item.label : ' '}
                </AppText>
              )
            })}
          </View>
        </View>
      ) : null}

      <StatStrip
        order="labelFirst"
        items={[
          { label: 'Jobs', value: String(data?.jobsCount ?? 0) },
          { label: 'Avg job', value: formatAUD(data?.avgJobValue ?? 0) },
          { label: 'Pending', value: formatAUD(data?.pendingPayout ?? 0) },
        ]}
      />

      {recent.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel label="Recent" />
          <ListGroup topDivider={false}>
            {recent.map((inv, i) => {
              const paid = inv.status === 'PAID'
              const status = invoiceStatusDisplay(inv)
              const amount = formatAUD(inv.totalCents)
              const subtitle = paid && inv.paidAt ? `Paid ${format(new Date(inv.paidAt), 'EEE d MMM')}` : status.label
              return (
                <View
                  key={inv.id}
                  accessible
                  accessibilityLabel={`${inv.invoiceNumber}, ${subtitle}, ${amount}`}
                  style={[styles.recentRow, i < recent.length - 1 && styles.recentDivider]}
                >
                  <View style={styles.recentText}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {inv.invoiceNumber}
                    </AppText>
                    {paid ? (
                      <AppText variant="label" tone="muted">
                        {subtitle}
                      </AppText>
                    ) : (
                      <StatusText label={status.label} tone={status.tone} size="sm" />
                    )}
                  </View>
                  <AppText variant="bodyStrong" tone={paid ? 'default' : 'muted'} tabular>
                    {amount}
                  </AppText>
                </View>
              )
            })}
          </ListGroup>
        </View>
      ) : null}

      {ownerAllowed ? (
        <View style={styles.payoutAction}>
          <Button
            label="Request Early Payout"
            size="lg"
            loading={payoutLoading}
            onPress={requestPayout}
          />
          <AppText variant="caption" tone="muted" align="center">
            Instant transfer. Fees may apply.
          </AppText>
        </View>
      ) : null}

      {ownerAllowed ? (
        <View style={styles.section}>
          <SectionLabel label="Payouts" />
          {payoutsState === 'loading' ? (
            <Card tone="fill" padding="md">
              <ActivityIndicator accessibilityLabel="Loading payouts" color={colors.accent} />
            </Card>
          ) : payoutsState === 'forbidden' ? (
            <Card tone="fill" padding="md">
              <AppText variant="bodySm" tone="muted">
                Only the business owner can view payouts.
              </AppText>
            </Card>
          ) : payoutsState === 'error' ? (
            <Card tone="fill" padding="md" style={styles.errorCard}>
              <AppText variant="bodySm" tone="muted">
                Couldn’t load payouts. Check your connection and try again.
              </AppText>
              <Button
                label="Try again"
                variant="secondary"
                size="md"
                accessibilityLabel="Try again loading payouts"
                onPress={() => fetchPayouts(true)}
              />
            </Card>
          ) : payouts.length === 0 ? (
            <Card tone="fill" padding="md">
              <AppText variant="bodySm" tone="muted">
                No payouts yet
              </AppText>
            </Card>
          ) : (
            <ListGroup>
              {payouts.map((item, i) => {
                const status = payoutStatus(item.status)
                const amount = formatAUD(item.amountCents)
                const created = day(item.createdAt)
                const timing = item.paidAt
                  ? `Paid ${day(item.paidAt)}`
                  : item.expectedArrivalAt
                    ? `Arrives ${day(item.expectedArrivalAt)}`
                    : null
                const subtitle = [created, timing].filter(Boolean).join(' · ')
                return (
                  <View key={item.id} accessible accessibilityLabel={`${amount}, ${status.label}, ${subtitle}`}>
                    <ListRow
                      title={amount}
                      subtitle={subtitle}
                      trailing={<StatusText label={status.label} tone={status.tone} />}
                      divider={i < payouts.length - 1}
                    />
                  </View>
                )
              })}
            </ListGroup>
          )}
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: t.space.xxl },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.l },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 90,
  },
  // Board: 1px hairline under the bars, drawn as its own line so empty days cannot hide it.
  baseline: { height: 1, backgroundColor: t.colors.hairline },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 8 },
  barEmpty: { borderRadius: 1 },
  chartLabels: { flexDirection: 'row', marginTop: 6 },
  barLabel: { flex: 1 },
  barLabelWide: { minWidth: 18 },
  payoutAction: { gap: t.space.xs },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.m, minHeight: 60, paddingVertical: t.space.s },
  recentDivider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  recentText: { flex: 1, minWidth: 0, gap: 1 },
  section: { gap: t.space.xs },
  errorCard: { gap: t.space.sm },
}))
