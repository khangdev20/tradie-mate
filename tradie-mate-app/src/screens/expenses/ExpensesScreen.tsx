import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  SectionLabel,
  makeStyles,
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

const PAGE = 25

const expenseName = (e: Expense) => `${e.supplier}, ${formatAUD(e.amountCents)}`

/** Expenses from Core (ADR-0047 / ADR-0050). Owner and manager only; no cached or invented amounts. */
export function ExpensesScreen({ navigation }: Props) {
  const styles = useStyles()
  const role = useActiveRole()
  const canKeepBooks = role !== 'tradie'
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

  useEffect(() => {
    if (canKeepBooks) load()
  }, [canKeepBooks, load])

  // Coming back from Add expense: read the list again (the first focus is the mount above).
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (firstFocus.current) {
          firstFocus.current = false
          return
        }
        if (canKeepBooks) load()
      }),
    [navigation, canKeepBooks, load],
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

  const header = <NavHeader title="Expenses" onLeadingPress={navigation.goBack} />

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

  return (
    <Screen
      contentStyle={styles.content}
      header={header}
      footer={
        <Button label="Add expense" size="lg" fullWidth icon="plus" onPress={() => navigation.navigate('AddExpense')} />
      }
    >
      {role === 'owner' || role === null ? (
        <ListGroup>
          <ListRow
            title="Tax report"
            subtitle="GST collected and GST on expenses"
            chevron
            onPress={() => navigation.navigate('TaxReport')}
            accessibilityHint="Opens the BAS estimate"
          />
        </ListGroup>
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
          <SectionLabel label="Recent" />
          <ListGroup>
            {expenses.map((expense) => (
              <ListRow
                key={expense.id}
                title={expense.supplier}
                subtitle={[
                  format(parseISO(expense.spentOn), 'd MMM yyyy'),
                  expense.gstCents > 0 ? `GST ${formatAUD(expense.gstCents)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={
                  <View style={styles.trailing}>
                    <AppText variant="bodyStrong" tabular>
                      {formatAUD(expense.amountCents)}
                    </AppText>
                    <Button
                      label="Delete"
                      variant="text"
                      size="sm"
                      accessibilityLabel={`Delete expense from ${expenseName(expense)}`}
                      onPress={() => confirmDelete(expense)}
                    />
                  </View>
                }
              />
            ))}
          </ListGroup>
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
  content: { paddingVertical: t.space.ml, gap: t.space.m },
  centered: { paddingVertical: t.space.xxl, alignItems: 'center' },
  trailing: { alignItems: 'flex-end' },
  more: { marginTop: t.space.m },
  note: { marginTop: t.space.m, textAlign: 'center' },
}))
