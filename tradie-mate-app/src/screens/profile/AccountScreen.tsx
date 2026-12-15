import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, RefreshControl, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Avatar,
  Card,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Screen,
  StatusDot,
  makeStyles,
  useTheme,
  type IconName,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useEntitlements } from '../../hooks/useEntitlements'
import api from '../../services/apiService'
import {
  buildReadinessChecklist,
  formatTradeLabel,
  type OnboardingStatusPayload,
  type ReadinessItem,
  type TradeDocumentPayload,
} from '../../utils/readiness'
import { accountAbnSample, accountContactSample, customersOnAppSample } from '../../sample/money'

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileMain' | 'Account'>

/** Board distance from the top of the screen to the title block (matches ui-native LargeTitle). */
const BOARD_TOP = 52

/**
 * Account.dc.html info row: small muted label, 16/500 value, optional muted line under it.
 * Tappable rows get the button role and speak label and value together.
 */
function InfoRow({
  label,
  value,
  caption,
  onPress,
  accessibilityHint,
  divider = true,
}: {
  label: string
  value: string
  caption?: string
  onPress?: () => void
  accessibilityHint?: string
  divider?: boolean
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const spoken = [label, value, caption].filter(Boolean).join(', ')
  const body = (
    <>
      <View style={styles.infoText}>
        <AppText variant="label" tone="muted">
          {label}
        </AppText>
        <AppText variant="bodyStrong">{value}</AppText>
        {caption ? (
          <AppText variant="label" tone="muted">
            {caption}
          </AppText>
        ) : null}
      </View>
      {onPress ? <Icon name="chevronRight" size={20} color={colors.textMuted} /> : null}
    </>
  )
  const rowStyle = [styles.infoRow, divider && styles.infoDivider]
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [...rowStyle, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    )
  }
  return (
    <View accessible accessibilityLabel={spoken} style={rowStyle}>
      {body}
    </View>
  )
}

const TILES: { label: string; icon: IconName; route: 'Documents' | 'Earnings' | 'Expenses' | 'Settings' }[] = [
  { label: 'Documents', icon: 'document', route: 'Documents' },
  { label: 'Earnings', icon: 'chart', route: 'Earnings' },
  { label: 'Expenses', icon: 'receipt', route: 'Expenses' },
  { label: 'Settings', icon: 'settings', route: 'Settings' },
]

export function AccountScreen({ navigation, route }: Props) {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { colors, space, size } = useTheme()
  const insets = useSafeAreaInsets()
  // Same top offset LargeTitle uses: the board's 52 pt, minus the inset Screen already adds.
  const titleTop = Math.max(0, BOARD_TOP - insets.top - 8)
  const { width, fontScale } = useWindowDimensions()
  const twoColumns = width < 2 * size.screenPadding + 4 * 78 + 3 * space.s || fontScale > 1.15

  const tradieId = useAuthStore((s) => s.tradieId)
  const firstName = useAuthStore((s) => s.firstName)
  const profileContext = useAuthStore((s) => s.profileContext)
  const logout = useAuthStore((s) => s.logout)
  const refreshProfileContext = useAuthStore((s) => s.refreshProfileContext)

  const { queue, syncQueue, clearAccountQueue } = useOfflineQueue()
  const { subscription } = useEntitlements()

  const [onboarding, setOnboarding] = useState<OnboardingStatusPayload | null>(null)
  const [readinessItems, setReadinessItems] = useState<ReadinessItem[]>([])
  const [customerCount, setCustomerCount] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [switchingProfile, setSwitchingProfile] = useState(false)

  const loadAccountSummary = useCallback(async () => {
    const [statusRes, docsRes, customersRes] = await Promise.allSettled([
      api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
      api.get('/documents') as Promise<{ data?: { documents?: TradeDocumentPayload[] } }>,
      api.get('/customers') as Promise<{ data?: { customers?: unknown[] } }>,
    ])

    const statusData = statusRes.status === 'fulfilled' ? statusRes.value?.data ?? null : null
    const docsData = docsRes.status === 'fulfilled' ? docsRes.value?.data?.documents ?? [] : []
    if (statusData || docsData.length > 0) {
      setOnboarding(statusData)
      setReadinessItems(buildReadinessChecklist(statusData, docsData))
    }

    if (customersRes.status === 'fulfilled') {
      const list = customersRes.value?.data?.customers
      if (Array.isArray(list)) setCustomerCount(list.length)
    }

    setRefreshing(false)
  }, [])

  useEffect(() => {
    loadAccountSummary()
  }, [loadAccountSummary])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    loadAccountSummary()
  }, [loadAccountSummary])

  const handleLogout = useCallback(() => {
    if (!tradieId || !queue.some((item) => item.tradieId === tradieId)) {
      logout()
      return
    }

    Alert.alert(t('auth.pendingTitle'), t('auth.pendingSignOut'), [
      { text: t('auth.cancel'), style: 'cancel' },
      {
        text: t('auth.signOutDiscard'),
        style: 'destructive',
        onPress: () => {
          clearAccountQueue(tradieId)
          logout()
        },
      },
      {
        text: t('auth.syncFirst'),
        onPress: async () => {
          const result = await syncQueue(true)
          if (result.success && useAuthStore.getState().tradieId === tradieId) await logout()
          else Alert.alert(t('auth.pendingTitle'), t('auth.syncFailed'))
        },
      },
    ])
  }, [tradieId, queue, logout, clearAccountQueue, syncQueue, t])

  const handleSwitchProfile = useCallback(() => {
    const profiles = profileContext?.profiles ?? []
    if (profiles.length <= 1 || switchingProfile) return
    Alert.alert(
      'Switch business profile',
      'Choose which organisation to work under.',
      [
        ...profiles.map((p) => ({
          text: `${p.orgName} (${p.role})${p.id === profileContext?.activeProfile.id ? ' ✓' : ''}`,
          onPress: async () => {
            if (p.id === profileContext?.activeProfile.id) return
            try {
              setSwitchingProfile(true)
              await api.post('/auth/profile', { profileId: p.id })
              await refreshProfileContext('changed')
              await loadAccountSummary()
            } catch (err: any) {
              Alert.alert('Switch failed', err?.message || 'Unable to switch profile.')
            } finally {
              setSwitchingProfile(false)
            }
          },
        })),
        { text: 'Cancel', style: 'cancel' },
      ],
    )
  }, [profileContext, switchingProfile, refreshProfileContext, loadAccountSummary])

  const accountFirst =
    profileContext?.account.firstName || onboarding?.tradie?.first_name || firstName || ''
  const accountLast =
    profileContext?.account.lastName || onboarding?.tradie?.last_name || ''
  const displayName = [accountFirst, accountLast].filter(Boolean).join(' ') || 'Account'

  const tradeLabel = formatTradeLabel(onboarding?.tradie?.trade_type)
  const readyCount = readinessItems.filter((item) => item.state === 'positive').length
  const totalCount = readinessItems.length
  const hasDanger = readinessItems.some((item) => item.state === 'danger')
  const hasWarningOrTodo = readinessItems.some((item) => item.state === 'warning' || item.state === 'todo')
  const readinessTone = hasDanger ? 'danger' : hasWarningOrTodo ? 'warning' : 'positive'
  const readinessSummary =
    totalCount > 0
      ? `${tradeLabel} · ${readyCount} of ${totalCount} ready for jobs`
      : `${tradeLabel} · Ready for jobs`

  const businessName =
    profileContext?.activeProfile.orgName || onboarding?.tradie?.business_name || 'Your business'
  const hasMultipleProfiles = (profileContext?.profiles?.length ?? 0) > 1
  // "· N on the app" has no API yet: dev builds only (src/sample/money.ts), never more than the total.
  const onApp =
    customerCount !== null && customersOnAppSample !== undefined
      ? Math.min(customersOnAppSample, customerCount)
      : undefined
  const customersSubtitle =
    customerCount !== null
      ? `${customerCount} ${customerCount === 1 ? 'customer' : 'customers'}${
          onApp !== undefined ? ` · ${onApp} on the app` : ''
        }`
      : 'Manage your customers'
  const contact = accountContactSample
  const businessCaption =
    [accountAbnSample ? `ABN ${accountAbnSample}` : null, hasMultipleProfiles ? 'Tap to switch' : null]
      .filter(Boolean)
      .join(' · ') || undefined
  const planLabel = subscription?.planCode
    ? subscription.planCode
        .split(/[_\s-]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
    : null
  const planSubtitle = planLabel
    ? `${planLabel} plan · Manage billing`
    : 'View plan and billing'
  const syncSubtitle =
    queue.length > 0 ? `${queue.length} waiting to sync` : 'All changes synced'

  const showBack = route?.name === 'Account'

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      {showBack ? (
        <IconButton icon="chevronLeft" accessibilityLabel="Back" onPress={navigation.goBack} />
      ) : null}

      <View style={[styles.headerBlock, { paddingTop: titleTop }]}>
        <View style={styles.headerText}>
          <AppText variant="title" accessibilityRole="header">
            {displayName}
          </AppText>
          {/* Board: the readiness line sits right under the name, coloured by its worst item. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={readinessSummary}
            accessibilityHint="Opens the readiness checklist"
            onPress={() => navigation.navigate('Readiness')}
            style={({ pressed }) => [styles.readinessRow, pressed && styles.pressed]}
          >
            <StatusDot tone={readinessTone} />
            <AppText
              variant="bodySm"
              weight="500"
              tone={readinessTone === 'danger' ? 'danger' : readinessTone === 'warning' ? 'warning' : 'accent'}
              style={styles.readinessText}
            >
              {readinessSummary}
            </AppText>
          </Pressable>
        </View>
        <Avatar name={displayName} size={64} />
      </View>

      <View style={styles.tiles}>
        {TILES.map((tile) => (
          <Card
            key={tile.label}
            padding="sm"
            style={[styles.tile, twoColumns && styles.half]}
            accessibilityLabel={tile.label}
            onPress={() => navigation.navigate(tile.route)}
          >
            <Icon name={tile.icon} />
            <AppText variant="caption" align="center" weight="500">
              {tile.label}
            </AppText>
          </Card>
        ))}
      </View>

      <View style={styles.info}>
        <AppText variant="label" tone="muted">
          Account info
        </AppText>
        <ListGroup>
          <InfoRow
            label="Customers"
            value={customersSubtitle}
            onPress={() => navigation.navigate('Customers')}
          />
          <ListRow
            title="Get paid"
            subtitle="Bank and payouts"
            chevron
            onPress={() => navigation.navigate('PayoutSetup')}
          />
          <ListRow
            title="Plan & billing"
            subtitle={planSubtitle}
            chevron
            onPress={() => navigation.navigate('BillingPlan')}
          />
          <ListRow
            title="Your website"
            subtitle="Your own look and web address"
            chevron
            onPress={() => navigation.navigate('Website')}
          />
          {contact ? (
            <InfoRow label="Contact" value={contact.phone} caption={contact.email} />
          ) : null}
          <InfoRow
            label="Business"
            value={businessName}
            caption={businessCaption}
            accessibilityHint={hasMultipleProfiles ? 'Switch business profile' : undefined}
            onPress={hasMultipleProfiles ? handleSwitchProfile : undefined}
          />
          <ListRow
            title="Reviews"
            subtitle="Customer feedback"
            chevron
            onPress={() => navigation.navigate('Reviews')}
          />
          <ListRow
            title="Integrations"
            subtitle="Xero accounting"
            chevron
            onPress={() => navigation.navigate('Integrations')}
          />
          <ListRow
            title="Nearby Supplies"
            subtitle="Find trade suppliers"
            chevron
            onPress={() => navigation.navigate('Supplies')}
          />
          <ListRow
            title="Team"
            subtitle="Manage team members"
            chevron
            onPress={() => navigation.navigate('Team')}
          />
          <ListRow
            title="Language"
            subtitle="App language"
            chevron
            onPress={() => navigation.navigate('Language')}
          />
          <ListRow
            title="Offline sync"
            subtitle={syncSubtitle}
            chevron
            divider={false}
            onPress={() => navigation.navigate('SyncHealth')}
          />
        </ListGroup>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={handleLogout}
        style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
      >
        <AppText variant="bodyStrong" tone="danger">
          Sign out
        </AppText>
      </Pressable>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    gap: t.space.m,
    paddingTop: t.space.s,
    paddingBottom: t.space.xxl,
  },
  headerBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.m,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  // Board: margin -6 / padding 10 keeps a 44 pt target without pushing the tiles down.
  readinessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: t.size.touch,
    marginVertical: -6,
  },
  readinessText: {
    flex: 1,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.s,
  },
  tile: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: t.size.touch,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.s,
    paddingHorizontal: t.space.xs,
  },
  half: {
    flexBasis: '46%',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 60,
    paddingVertical: t.space.s,
  },
  infoDivider: {
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  infoText: {
    flex: 1,
    minWidth: 0,
  },
  info: {
    gap: t.space.xs,
    marginTop: t.space.s,
  },
  signOutBtn: {
    marginTop: t.space.s,
    minHeight: t.size.buttonMd,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fillButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
}))
