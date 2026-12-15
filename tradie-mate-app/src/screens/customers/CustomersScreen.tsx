import React, { useEffect, useState } from 'react'
import { AccessibilityInfo, Alert, FlatList, Platform, Pressable, Share, useWindowDimensions, View } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery } from '@tanstack/react-query'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Avatar, Button, EmptyState, ListRow, NavHeader, Screen, SearchField, SegmentedControl, StatusText } from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles, useTheme } from '@tradiemate/ui-native'
import { customerKeys, type Customer } from './customerTypes'
import { sampleCustomersOnApp } from '../../sample/business'

type Filter = 'all' | 'on_app' | 'not_invited'
type Props = NativeStackScreenProps<ProfileStackParamList, 'Customers'>

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'on_app', label: 'On the app' },
  { value: 'not_invited', label: 'Not invited' },
]

const isOnApp = (customer: Customer) => customer.source !== 'MANUAL'
const customerCount = (count: number) => `${count} ${count === 1 ? 'customer' : 'customers'}`

async function fetchCustomers(search: string, filter: Filter, signal: AbortSignal) {
  const response = await api.get<unknown, { data: { customers: Customer[] } }>('/customers', {
    params: { search: search || undefined, filter },
    signal,
  })
  return response.data.customers
}

async function inviteCustomer(name: string) {
  const firstName = name.split(/\s+/)[0]
  try {
    await Share.share({ message: `Hi ${firstName}, I'd like to invite you to TradieMate. Learn more at https://tradiemate.com.au` })
  } catch {
    Alert.alert('Could not open sharing', 'Please try again.')
  }
}

export function CustomersScreen({ navigation }: Props) {
  const styles = useStyles()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { space } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const stackInvite = width < 360 || fontScale > 1.25
  const tradieId = useAuthStore((state) => state.tradieId)
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const isFiltered = !!searchTerm || filter !== 'all'
  const isTyping = searchTerm !== search.trim()

  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(search.trim()), 300)
    return () => clearTimeout(timeout)
  }, [search])

  const listKey = customerKeys.lists(tradieId)
  const allCustomers = useQuery({
    queryKey: [...listKey, '', 'all'],
    queryFn: ({ signal }) => fetchCustomers('', 'all', signal),
    staleTime: 30_000,
  })
  const filteredCustomers = useQuery({
    queryKey: [...listKey, searchTerm, filter],
    queryFn: ({ signal }) => fetchCustomers(searchTerm, filter, signal),
    enabled: isFiltered,
    staleTime: 30_000,
  })
  const results = isFiltered ? filteredCustomers : allCustomers
  const total = allCustomers.data?.length
  // "N on the app" has no real app-link flag behind it yet (the API's on_app filter is a
  // placeholder), so the count is a dev-only sample and release builds show the total alone (ADR-0057).
  const onAppSample = sampleCustomersOnApp()
  const summary =
    total === undefined
      ? undefined
      : onAppSample === undefined
        ? customerCount(total)
        : `${customerCount(total)} · ${Math.min(onAppSample, total)} on the app`
  const resultCount = results.data?.length
  const resultLabel = resultCount === undefined ? undefined : `${customerCount(resultCount)} found`
  const announcement = isFiltered ? resultLabel : summary

  useEffect(() => {
    if (Platform.OS === 'ios' && isFocused && !isTyping && announcement) {
      AccessibilityInfo.announceForAccessibility(announcement)
    }
  }, [announcement, filter, isFocused, isTyping, searchTerm])

  let emptyState = <EmptyState title={isFiltered ? 'No matching customers' : 'No customers yet'} />
  if (results.isPending) emptyState = <EmptyState title="Loading customers…" />
  if (results.isError) {
    emptyState = <EmptyState title="Could not load customers" actionLabel="Try again" onActionPress={() => results.refetch()} />
  }

  return (
    <Screen
      header={
        <NavHeader
          title="Customers"
          leadingLabel="Back to Account"
          onLeadingPress={navigation.goBack}
          right={
            // The board has no add button (its footer is the out-of-scope Invite flow), so Add customer
            // is a header text action instead of a footer button (ADR-0057).
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add customer"
              hitSlop={8}
              onPress={() => navigation.navigate('CustomerDetail', {})}
              style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            >
              <AppText variant="bodySm" weight="500" tone="accent">
                Add
              </AppText>
            </Pressable>
          }
        />
      }
    >
      <View style={styles.controls}>
        {summary ? <AppText variant="label" tone="muted" accessibilityLiveRegion={isFiltered ? 'none' : 'polite'}>{summary}</AppText> : null}
        <SearchField
          accessibilityLabel="Search customers by name, phone or suburb"
          placeholder="Search name or suburb"
          autoCapitalize="none"
          value={search}
          onChangeText={setSearch}
        />
        <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Filter customers" />
        {isFiltered && !results.isError ? (
          <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
            {isTyping ? 'Searching customers…' : (resultLabel ?? 'Loading results…')}
          </AppText>
        ) : null}
      </View>
      <FlatList
        data={results.data}
        keyExtractor={(customer) => customer.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.sm }]}
        refreshing={results.isRefetching}
        onRefresh={() => {
          if (isFiltered) allCustomers.refetch()
          results.refetch()
        }}
        ListEmptyComponent={emptyState}
        renderItem={({ item }) => {
          const onApp = isOnApp(item)
          const status = onApp ? 'On the app' : 'Not invited'
          const jobs = `${item.totalJobs} ${item.totalJobs === 1 ? 'job' : 'jobs'}`
          return (
            <View style={[styles.customerRow, !onApp && stackInvite && styles.stackedRow]}>
              <ListRow
                title={item.name}
                subtitle={item.suburb ? `${item.suburb} · ${jobs}` : jobs}
                leading={<Avatar name={item.name} size={52} tone="strong" />}
                value={status}
                trailing={
                  onApp ? (
                    <StatusText label={status} tone="positive" />
                  ) : (
                    <AppText variant="label" tone="muted" style={styles.notInvited}>
                      {status}
                    </AppText>
                  )
                }
                emphasis
                divider={false}
                style={styles.customer}
                onPress={() => navigation.navigate('CustomerDetail', { customerId: item.id })}
              />
              {!onApp ? (
                <Button
                  label="Invite"
                  accessibilityLabel={`Invite ${item.name}`}
                  accessibilityHint="Opens the share sheet"
                  variant="secondary"
                  size="sm"
                  fullWidth={false}
                  onPress={() => inviteCustomer(item.name)}
                  style={stackInvite ? styles.stackedInvite : undefined}
                />
              ) : null}
            </View>
          )
        }}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  controls: { gap: t.space.sm, paddingTop: t.space.sm },
  list: { paddingTop: t.space.s, paddingBottom: t.space.sm },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  customer: { flex: 1, minHeight: 84 },
  stackedRow: { flexDirection: 'column', alignItems: 'stretch' },
  stackedInvite: { alignSelf: 'flex-end', marginBottom: t.space.s },
  notInvited: { alignSelf: 'center' },
  add: { minWidth: t.size.touch, minHeight: t.size.touch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}))
