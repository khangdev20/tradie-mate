import React, { useCallback, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native'
import { format } from 'date-fns'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { Colors } from '../../constants/colors'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { formatAUD } from '../../utils/gst'
import {
  AppText,
  Button,
  ListGroup,
  ListRow,
  NavHeader,
  StatusText,
  type StatusTone,
} from '@tradiemate/ui-native'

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

const PAYOUT_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  processing: { label: 'Processing', tone: 'warning' },
  paid: { label: 'Paid', tone: 'positive' },
  failed: { label: 'Failed', tone: 'danger' },
}

const payoutStatus = (raw: string): { label: string; tone: StatusTone } =>
  PAYOUT_STATUS[raw.toLowerCase()] ?? { label: raw, tone: 'neutral' }

const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')

function formatCents(cents: number): string {
  return formatAUD(cents)
}

export function EarningsScreen({ navigation }: any) {
  const role = useActiveRole()
  const ownerAllowed = role === 'owner' || role === null
  const [period, setPeriod] = useState<Period>('month')
  const [data, setData] = useState<EarningsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payouts, setPayouts] = useState<PayoutItem[]>([])
  const [payoutsState, setPayoutsState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')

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

  useEffect(() => {
    fetchStats(period)
  }, [period, fetchStats])

  useEffect(() => {
    if (ownerAllowed) fetchPayouts()
  }, [ownerAllowed, fetchPayouts])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchStats(period)
    if (ownerAllowed) fetchPayouts()
  }, [period, fetchStats, ownerAllowed, fetchPayouts])

  const requestPayout = useCallback(async () => {
    Alert.alert(
      'Request Payout',
      `Request an instant payout of your available balance?\n\nInstant transfer fee may apply.`,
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
              Alert.alert('Payout Requested', `${formatCents(payout.amount)} payout is processing.`)
              fetchStats(period)
              if (ownerAllowed) fetchPayouts()
            } catch (err: any) {
              Alert.alert('Payout Failed', err?.message || err?.response?.data?.error?.message || 'Failed to request payout.')
            } finally {
              setPayoutLoading(false)
            }
          },
        },
      ]
    )
  }, [period, fetchStats, ownerAllowed, fetchPayouts])

  const PERIOD_LABELS: Record<Period, string> = {
    week: 'This Week',
    month: 'This Month',
    year: 'This Year',
  }

  const header = (
    <NavHeader
      title="Earnings"
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.cta} />
        </View>
      </View>
    )
  }

  const chartMax = data ? Math.max(...data.chartData.map((d) => d.amount), 1) : 1

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cta} />}
      >

        {/* Period Selector */}
        <View style={styles.periodSelector}>
          {(['week', 'month', 'year'] as Period[]).map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.periodTab, period === p && styles.periodTabActive]}
              onPress={() => setPeriod(p)}
              activeOpacity={0.7}
            >
              <Text style={[styles.periodTabText, period === p && styles.periodTabTextActive]}>
                {PERIOD_LABELS[p]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Stats Cards */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>TOTAL EARNED</Text>
            <Text style={styles.statValue}>{formatCents(data?.totalEarned ?? 0)}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>JOBS COMPLETED</Text>
            <Text style={styles.statValue}>{data?.jobsCount ?? 0}</Text>
          </View>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>AVG JOB VALUE</Text>
            <Text style={styles.statValue}>{formatCents(data?.avgJobValue ?? 0)}</Text>
          </View>
          <View style={[styles.statCard, styles.pendingCard]}>
            <Text style={[styles.statLabel, { color: Colors.warning }]}>PENDING PAYOUT</Text>
            <Text style={[styles.statValue, { color: Colors.warning }]}>
              {formatCents(data?.pendingPayout ?? 0)}
            </Text>
          </View>
        </View>

        {/* Bar Chart */}
        {data && data.chartData.length > 0 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Revenue Overview</Text>
            <View style={styles.chart}>
              {data.chartData.map((item, index) => {
                const heightPercent = chartMax > 0 ? (item.amount / chartMax) * 100 : 0
                const crowded = data.chartData.length > 14
                const labelled = !crowded || index === 0 || (index + 1) % 5 === 0
                return (
                  <View
                    key={index}
                    style={styles.barWrapper}
                    accessible
                    accessibilityLabel={`${item.label}, ${formatCents(item.amount)}`}
                  >
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.bar,
                          { height: `${Math.max(heightPercent, 2)}%` as any },
                          item.amount === 0 && styles.barEmpty,
                        ]}
                      />
                    </View>
                    <Text style={[styles.barLabel, crowded && styles.barLabelWide]} numberOfLines={1}>
                      {labelled ? item.label : ' '}
                    </Text>
                  </View>
                )
              })}
            </View>
          </View>
        )}

        {/* Payout Button (owner only) */}
        {ownerAllowed && (
          <View style={styles.payoutSection}>
            <TouchableOpacity
              style={[styles.payoutButton, payoutLoading && styles.payoutButtonDisabled]}
              onPress={requestPayout}
              disabled={payoutLoading}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Request Early Payout"
            >
              {payoutLoading ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <MaterialCommunityIcons name="bank-transfer-out" size={20} color={Colors.white} />
                  <Text style={styles.payoutButtonText}>Request Early Payout</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.payoutHint}>Instant transfer. Fees may apply.</Text>
          </View>
        )}

        {/* Payout History (owner only, ADR-0050 item 7) */}
        {ownerAllowed && (
          <View style={styles.payoutHistorySection}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              Payouts
            </AppText>
            {payoutsState === 'loading' ? (
              <View style={styles.payoutMessageCard}>
                <ActivityIndicator accessibilityLabel="Loading payouts" color={Colors.cta} />
              </View>
            ) : payoutsState === 'forbidden' ? (
              <View style={styles.payoutMessageCard}>
                <AppText variant="body" tone="muted">
                  Only the business owner can view payouts.
                </AppText>
              </View>
            ) : payoutsState === 'error' ? (
              <View style={styles.payoutMessageCard}>
                <AppText variant="body" tone="muted">
                  Couldn’t load payouts. Check your connection and try again.
                </AppText>
                <Button
                  label="Try again"
                  variant="secondary"
                  size="md"
                  accessibilityLabel="Try again loading payouts"
                  onPress={() => fetchPayouts(true)}
                />
              </View>
            ) : payouts.length === 0 ? (
              <View style={styles.payoutMessageCard}>
                <AppText variant="body" tone="muted">
                  No payouts yet
                </AppText>
              </View>
            ) : (
              <ListGroup>
                {payouts.map((item, i) => {
                  const status = payoutStatus(item.status)
                  const amount = formatCents(item.amountCents)
                  const created = day(item.createdAt)
                  const timing = item.paidAt
                    ? `Paid ${day(item.paidAt)}`
                    : item.expectedArrivalAt
                      ? `Arrives ${day(item.expectedArrivalAt)}`
                      : null
                  const subtitle = [created, timing].filter(Boolean).join(' · ')
                  return (
                    <View
                      key={item.id}
                      accessible
                      accessibilityLabel={`${amount}, ${status.label}, ${subtitle}`}
                    >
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
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  periodSelector: {
    flexDirection: 'row',
    margin: 16,
    backgroundColor: Colors.elevated,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  periodTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  periodTabActive: {
    backgroundColor: Colors.cta,
  },
  periodTabText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textMuted,
  },
  periodTabTextActive: {
    color: Colors.white,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.elevated,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    padding: 16,
    gap: 6,
  },
  pendingCard: {
    borderColor: Colors.warningLight,
    backgroundColor: Colors.warningPale,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.06,
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  chartCard: {
    margin: 16,
    backgroundColor: Colors.elevated,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    padding: 16,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 16,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 120,
    gap: 4,
  },
  barWrapper: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    backgroundColor: Colors.cta,
    borderRadius: 3,
    minHeight: 4,
  },
  barEmpty: {
    backgroundColor: Colors.stoneLight,
  },
  barLabel: {
    fontSize: 9,
    color: Colors.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  // Wider than its bar so two digits are not cut off.
  barLabelWide: {
    width: 18,
  },
  payoutSection: {
    margin: 16,
    gap: 8,
    alignItems: 'center',
  },
  payoutButton: {
    width: '100%',
    height: 52,
    backgroundColor: Colors.cta,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payoutButtonDisabled: {
    opacity: 0.7,
  },
  payoutButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.white,
  },
  payoutHint: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  payoutHistorySection: {
    marginHorizontal: 16,
    marginTop: 8,
    gap: 10,
  },
  payoutMessageCard: {
    backgroundColor: Colors.elevated,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
    alignItems: 'flex-start',
  },
})
