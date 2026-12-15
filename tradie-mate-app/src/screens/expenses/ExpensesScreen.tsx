import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  Button,
  Card,
  EmptyState,
  HeroValue,
  Icon,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Expenses'>

export type Expense = {
  id: string
  supplier: string
  spentOn: string
  amountCents: number
  gstCents: number
  currency: string
  jobId: string | null
  createdAt: string
  updatedAt: string
}

type YearReport = {
  from: string
  empty: boolean
  bas: { basGstToPayCents: number } | null
}

const PAGE = 25
const TAX_ROW_FALLBACK = 'GST collected and GST on expenses'

const expenseName = (e: Expense) => `${e.supplier}, ${formatAUD(e.amountCents)}`

/** Newest spend first (board), then newest entry for the same day. */
const byDateDesc = (a: Expense, b: Expense) =>
  b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt)

/** "Tue 24 Nov" (board); the year is added only when it is not this year. */
function formatSpentOn(spentOn: string, now: Date) {
  const day = parseISO(spentOn)
  return format(day, day.getFullYear() === now.getFullYear() ? 'EEE d MMM' : 'EEE d MMM yyyy')
}

/** "FY 2025-26 · GST to pay $3,359.00" from the financial-year BAS estimate; undefined when there is none. */
export function taxRowSubtitle(report: YearReport | null | undefined): string | undefined {
  if (!report || report.empty || !report.bas || typeof report.from !== 'string') return undefined
  const start = Number(report.from.slice(0, 4))
  if (!Number.isFinite(start)) return undefined
  const fy = `FY ${start}-${String(start + 1).slice(2)}`
  const cents = report.bas.basGstToPayCents
  return cents < 0 ? `${fy} · GST refund ${formatAUD(-cents)}` : `${fy} · GST to pay ${formatAUD(cents)}`
}

/** Expenses from Core (ADR-0047 / ADR-0050). Owner and manager only; no cached or invented amounts. */
export function ExpensesScreen({ navigation }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const role = useActiveRole()
  const canKeepBooks = role !== 'tradie'
  const canSeeTax = role === 'owner' || role === null
  const [taxSubtitle, setTaxSubtitle] = useState<string>()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const firstFocus = useRef(true)

  const load = useCallback(async () => {
    setState('loading')
    try {
      const res = (await api.get(`/earnings/expenses?limit=${PAGE}`)) as any
      setExpenses(res.data.expenses)
      setNextCursor(res.data.nextCursor)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  // Tax report row subtitle: this financial year's BAS estimate (owner only). Quiet on failure:
  // the row keeps its plain subtitle and the report itself shows any error.
  const loadTaxSubtitle = useCallback(async () => {
    try {
      const res = (await api.get('/earnings/tax-report?period=year')) as any
      setTaxSubtitle(taxRowSubtitle(res?.data))
    } catch {
      setTaxSubtitle(undefined)
    }
  }, [])

  useEffect(() => {
    if (canKeepBooks) load()
  }, [canKeepBooks, load])

  useEffect(() => {
    if (canSeeTax) loadTaxSubtitle()
  }, [canSeeTax, loadTaxSubtitle])

  // Coming back from Add expense: read the list again (the first focus is the mount above).
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (firstFocus.current) {
          firstFocus.current = false
          return
        }
        if (canKeepBooks) load()
        if (canSeeTax) loadTaxSubtitle()
      }),
    [navigation, canKeepBooks, canSeeTax, load, loadTaxSubtitle],
  )

  const loadMore = async () => {
    if (!nextCursor) return
    setLoadingMore(true)
    try {
      const res = (await api.get(`/earnings/expenses?limit=${PAGE}&cursor=${encodeURIComponent(nextCursor)}`)) as any
      setExpenses((current) => [...current, ...res.data.expenses])
      setNextCursor(res.data.nextCursor)
    } catch {
      AccessibilityInfo.announceForAccessibility('Couldn’t load more expenses.')
      Alert.alert('Couldn’t load more expenses', 'Check your connection and try again.')
    } finally {
      setLoadingMore(false)
    }
  }

  const confirmDelete = (expense: Expense) => {
    Alert.alert('Delete expense?', `${expenseName(expense)}. It will be removed from your tax report.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/earnings/expenses/${expense.id}`)
            setExpenses((current) => current.filter((item) => item.id !== expense.id))
            AccessibilityInfo.announceForAccessibility(`Deleted expense from ${expense.supplier}.`)
          } catch (err: any) {
            Alert.alert('Couldn’t delete this expense', err?.message || 'Check your connection and try again.')
          }
        },
      },
    ])
  }

  const header = <NavHeader title="Expenses" leadingLabel="Back to Account" onLeadingPress={navigation.goBack} />

  if (!canKeepBooks) {
    return (
      <Screen contentStyle={styles.content} header={header}>
        <EmptyState
          title="Expenses"
          message="Only the business owner or a manager can record expenses."
          icon="lock"
        />
      </Screen>
    )
  }

  const now = new Date()
  const sorted = [...expenses].sort(byDateDesc)
  // The month summary only counts what is loaded (ADR-0051 Slice 1), so it shows once the whole
  // list is in: with another page to load the total could be short.
  const complete = state === 'ready' && nextCursor === null
  const monthKey = format(now, 'yyyy-MM')
  const thisMonth = expenses.filter((expense) => expense.spentOn.startsWith(monthKey))
  const monthTotal = thisMonth.reduce((sum, expense) => sum + expense.amountCents, 0)
  const monthGst = thisMonth.reduce((sum, expense) => sum + expense.gstCents, 0)
  const taxSubtitleText = taxSubtitle ?? TAX_ROW_FALLBACK
  const countLabel = complete ? `${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'}` : 'Recent'

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={header}
      footer={
        <ScreenFooter divider>
          <Button label="Add expense" size="lg" fullWidth icon="plus" onPress={() => navigation.navigate('AddExpense')} />
        </ScreenFooter>
      }
    >
      {complete && expenses.length > 0 ? (
        <HeroValue
          label={`${format(now, 'MMMM')} so far`}
          value={formatAUD(monthTotal)}
          delta={monthGst > 0 ? `${formatAUD(monthGst)} GST you can claim` : undefined}
          deltaTone="accent"
        />
      ) : null}

      {canSeeTax ? (
        <Card
          tone="fill"
          padding="sm"
          style={styles.taxRow}
          onPress={() => navigation.navigate('TaxReport')}
          accessibilityLabel={`Tax report, ${taxSubtitleText}`}
          accessibilityHint="Opens the BAS estimate"
        >
          <View style={styles.taxText}>
            <AppText variant="bodySm" weight="600">
              Tax report
            </AppText>
            <AppText variant="caption" tone="muted">
              {taxSubtitleText}
            </AppText>
          </View>
          <Icon name="chevronRight" size={20} color={colors.textSubtle} />
        </Card>
      ) : null}

      {state === 'loading' ? (
        <View style={styles.centered}>
          <ActivityIndicator accessibilityLabel="Loading expenses" />
        </View>
      ) : state === 'error' ? (
        <EmptyState
          title="Couldn’t load expenses"
          message="Check your connection and try again."
          actionLabel="Try again"
          onActionPress={load}
        />
      ) : expenses.length === 0 ? (
        <EmptyState
          title="No expenses yet"
          message="Add receipts as you go. They count towards GST on expenses in your tax report."
          actionLabel="Add expense"
          onActionPress={() => navigation.navigate('AddExpense')}
        />
      ) : (
        <View>
          <SectionLabel label={countLabel} />
          <View>
            {sorted.map((expense, index) => (
              <ListRow
                key={expense.id}
                title={expense.supplier}
                subtitle={formatSpentOn(expense.spentOn, now)}
                divider={index < sorted.length - 1}
                style={styles.row}
                trailing={
                  <View style={styles.trailing}>
                    <AppText variant="bodyStrong" weight="600" tabular>
                      {formatAUD(expense.amountCents)}
                    </AppText>
                    {expense.gstCents > 0 ? (
                      <AppText variant="caption" tone="muted" tabular>
                        {`GST ${formatAUD(expense.gstCents)}`}
                      </AppText>
                    ) : null}
                    <Button
                      label="Delete"
                      variant="text"
                      size="sm"
                      accessibilityLabel={`Delete expense from ${expenseName(expense)}`}
                      onPress={() => confirmDelete(expense)}
                      style={styles.delete}
                    />
                  </View>
                }
              />
            ))}
          </View>
          {nextCursor ? (
            <Button
              label="Load more"
              variant="secondary"
              size="md"
              loading={loadingMore}
              accessibilityLabel="Load more expenses"
              onPress={loadMore}
              style={styles.more}
            />
          ) : null}
          <AppText variant="caption" tone="muted" style={styles.note}>
            GST on expenses is worked out by TradieMate from what you enter. Guide only, not tax advice.
          </AppText>
        </View>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.ml, paddingBottom: t.space.ml, gap: t.space.m },
  centered: { paddingVertical: t.space.xxl, alignItems: 'center' },
  taxRow: {
    borderRadius: t.radius.control,
    minHeight: t.size.row,
    paddingHorizontal: t.space.m,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
  },
  taxText: { flex: 1, minWidth: 0 },
  row: { minHeight: 84 },
  trailing: { alignItems: 'flex-end' },
  delete: { alignSelf: 'flex-end' },
  more: { marginTop: t.space.m },
  note: { marginTop: t.space.m },
}))
