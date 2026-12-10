import React, { useState, useEffect } from 'react'
import {
  View,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native'
import {
  AppText,
  Button,
  Icon,
  NavHeader,
  StatusText,
  type StatusTone,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { SyncIndicator } from '../../components/shared/SyncIndicator'
import api from '../../services/apiService'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'

interface BillingPlan {
  code: string
  displayName: string
  priceCents: number
  currency: string
  billingInterval: string
  features: string[]
}

export function ProfileScreen({ navigation }: any) {
  const { t } = useTranslation('common')
  const { subscription, getEntitlement } = useEntitlements()
  const { logout, tradieId } = useAuthStore()
  const { queue, syncQueue, clearAccountQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const { colors } = useTheme()
  const styles = useStyles()

  const [plans, setPlans] = useState<BillingPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const handleLogout = () => {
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
  }

  const loadPlans = async () => {
    try {
      setPlansLoading(true)
      const res = await api.get('/billing/plans') as any
      if (res && res.success) {
        setPlans(res.data.plans || [])
      }
    } catch (err) {
      console.warn('Failed to load plans:', err)
      // Provide fallback plans if API fails
      setPlans([
        {
          code: 'FREE',
          displayName: 'Free',
          priceCents: 0,
          currency: 'AUD',
          billingInterval: 'MONTH',
          features: ['10 jobs/mo', '5 invoices/mo', 'Offline Sync', 'Ready for jobs checklist']
        },
        {
          code: 'SOLO',
          displayName: 'Solo',
          priceCents: 1900,
          currency: 'AUD',
          billingInterval: 'MONTH',
          features: ['Unlimited jobs & invoices', 'Tap to Pay', 'Live customer tracking', 'Xero Sync', 'Tax report & BAS estimate', '7-day free trial']
        }
      ])
    } finally {
      setPlansLoading(false)
    }
  }

  useEffect(() => {
    loadPlans()
  }, [])

  const handleUpgrade = async (planCode: string) => {
    try {
      setActionLoading(true)
      const res = await api.post('/billing/checkout-session', {
        planCode,
        successUrl: 'tradiemate://billing/success',
        cancelUrl: 'tradiemate://billing/cancel'
      }) as any
      
      if (res && res.success && res.data.checkoutUrl) {
        Linking.openURL(res.data.checkoutUrl)
      } else {
        throw new Error('Checkout URL not found')
      }
    } catch (err: any) {
      Alert.alert('Checkout Failed', err.message || 'Unable to open Stripe checkout.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleManageBilling = async () => {
    try {
      setActionLoading(true)
      const res = await api.post('/billing/portal-session', {
        returnUrl: 'tradiemate://billing/portal',
      }) as any
      if (res && res.success && res.data.portalUrl) {
        Linking.openURL(res.data.portalUrl)
      } else {
        throw new Error('Portal URL not found')
      }
    } catch (err: any) {
      Alert.alert('Portal Failed', err.message || 'Unable to open Stripe portal.')
    } finally {
      setActionLoading(false)
    }
  }

  const formatAUD = (cents: number) => {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 0,
    }).format(cents / 100)
  }

  const getStatusTone = (status: string): StatusTone => {
    switch (status) {
      case 'ACTIVE': return 'positive'
      case 'TRIALING': return 'neutral'
      case 'PAST_DUE': return 'warning'
      case 'CANCELED': return 'danger'
      default: return 'neutral'
    }
  }

  // Calculate Limits usage percentages
  const maxJobs = getEntitlement('maxJobsPerMonth')
  const maxInvoices = getEntitlement('maxInvoicesPerMonth')
  const currentJobs = subscription?.usage.jobsCreated ?? 0
  const currentInvoices = subscription?.usage.invoicesCreated ?? 0

  const jobsPct = maxJobs > 0 ? Math.min(100, (currentJobs / maxJobs) * 100) : 0
  const invoicesPct = maxInvoices > 0 ? Math.min(100, (currentInvoices / maxInvoices) * 100) : 0

  const canGoBack = typeof navigation?.canGoBack === 'function' ? navigation.canGoBack() : false

  return (
    <SafeAreaView style={styles.container}>
      {canGoBack ? (
        <NavHeader
          title="Account & Plan"
          onLeadingPress={() => navigation.goBack()}
        />
      ) : (
        <View style={styles.header}>
          <AppText variant="navTitle">Account & Plan</AppText>
          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="Sign Out"
          >
            <AppText variant="label" tone="danger" weight="500">Sign Out</AppText>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Subscription Status Card */}
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View>
              <AppText variant="micro" tone="muted">Current Plan</AppText>
              <AppText variant="subtitle" style={styles.planName}>
                {subscription ? subscription.planCode.replace('_', ' ') : 'SOLO STARTER'}
              </AppText>
            </View>
            <StatusText
              label={subscription ? subscription.status : 'TRIALING'}
              tone={getStatusTone(subscription ? subscription.status : 'TRIALING')}
            />
          </View>
          
          {subscription?.currentPeriodEnd && (
            <AppText variant="micro" tone="muted" style={styles.expiryText}>
              Period ends: {format(new Date(subscription.currentPeriodEnd), 'dd MMMM yyyy')}
            </AppText>
          )}

          {subscription && (
            <TouchableOpacity 
              style={styles.portalBtn} 
              onPress={handleManageBilling}
              disabled={actionLoading}
              accessibilityRole="button"
              accessibilityLabel="Manage Invoice & Billing"
            >
              <MaterialCommunityIcons name="cog" size={16} color={colors.accent} />
              <AppText variant="caption" tone="accent" weight="500" style={styles.portalBtnText}>Manage Invoice & Billing</AppText>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={styles.syncRow}
          onPress={() => navigation.navigate('SyncHealth')}
          accessibilityRole="button"
          accessibilityLabel="Sync health"
        >
          <SyncIndicator
            status={isConnected ? (queue.length > 0 ? 'syncing' : 'online') : 'offline'}
            queuedCount={queue.length}
          />
          <Icon name="chevronRight" size={20} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.section}>
          <AppText variant="micro" tone="muted" style={styles.sectionTitle}>Features</AppText>
          {[
            { label: 'Earnings & Payouts', screen: 'Earnings', icon: 'cash-multiple' },
            { label: 'Expenses', screen: 'Expenses', icon: 'receipt' },
            { label: 'Team Admin', screen: 'Team', icon: 'account-group' },
            { label: 'Documents', screen: 'Documents', icon: 'file-certificate' },
            { label: 'Customers', screen: 'Customers', icon: 'account-multiple-outline' },
            { label: 'Reviews', screen: 'Reviews', icon: 'star' },
            { label: 'Nearby Supplies', screen: 'Supplies', icon: 'store-marker' },
            { label: 'Integrations', screen: 'Integrations', icon: 'connection' },
            { label: 'AI Voice Agent', screen: 'VoiceAgent', icon: 'phone-in-talk' },
            { label: 'Settings', screen: 'Settings', icon: 'cog' },
            { label: 'Your website', screen: 'Website', icon: 'web' },
            { label: t('language.title'), screen: 'Language', icon: 'translate' },
            ...(__DEV__ ? [{ label: 'Design catalog (dev)', screen: 'DesignCatalog', icon: 'palette-swatch' }] : []),
          ].map((item) => (
            <TouchableOpacity
              key={item.screen}
              style={styles.menuRow}
              onPress={() => navigation.navigate(item.screen)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
            >
              <MaterialCommunityIcons name={item.icon} size={20} color={colors.accent} />
              <AppText variant="bodySm" weight="500" style={styles.menuLabel}>{item.label}</AppText>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Plan usage progress limits */}
        <View style={styles.section}>
          <AppText variant="micro" tone="muted" style={styles.sectionTitle}>Usage Limits</AppText>
          
          {/* Jobs limits progress */}
          <View style={styles.usageRow}>
            <View style={styles.usageLabels}>
              <AppText variant="caption" weight="500">Jobs Scheduled</AppText>
              <AppText variant="caption" tone="muted" weight="500">{currentJobs} / {maxJobs}</AppText>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${jobsPct}%`, backgroundColor: jobsPct >= 90 ? colors.dangerDot : colors.accent }]} />
            </View>
          </View>

          {/* Invoices limits progress */}
          <View style={styles.usageRow}>
            <View style={styles.usageLabels}>
              <AppText variant="caption" weight="500">Invoices Created</AppText>
              <AppText variant="caption" tone="muted" weight="500">{currentInvoices} / {maxInvoices}</AppText>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${invoicesPct}%`, backgroundColor: invoicesPct >= 90 ? colors.dangerDot : colors.accent }]} />
            </View>
          </View>
        </View>

        {/* Upgrade / Paywall Grid list */}
        <View style={styles.section}>
          <AppText variant="micro" tone="muted" style={styles.sectionTitle}>Upgrade Plan</AppText>
          {plansLoading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.plansLoading} />
          ) : (
            plans.map((plan) => {
              const isCurrent = subscription?.planCode === plan.code
              return (
                <View key={plan.code} style={[styles.planCard, isCurrent && styles.activePlanCard]}>
                  <View style={styles.planHeader}>
                    <AppText variant="bodyStrong" weight="600">{plan.displayName}</AppText>
                    <AppText variant="bodyStrong" weight="600" tone="accent">{formatAUD(plan.priceCents)} / mo</AppText>
                  </View>
                  
                  <View style={styles.planFeatures}>
                    {plan.features.map((feature, index) => (
                      <View key={index} style={styles.featureRow}>
                        <Icon name="check" size={14} color={colors.positiveDot} />
                        <AppText variant="caption" style={styles.featureText}>{feature}</AppText>
                      </View>
                    ))}
                  </View>

                  <Button
                    label={isCurrent ? 'Current Plan' : 'Subscribe'}
                    onPress={() => handleUpgrade(plan.code)}
                    variant={isCurrent ? 'secondary' : 'primary'}
                    disabled={isCurrent || actionLoading}
                    style={styles.planBtn}
                  />
                </View>
              )
            })
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space.l,
    paddingTop: t.space.l,
    paddingBottom: t.space.m,
    backgroundColor: t.colors.surface,
    borderBottomWidth: 1,
    borderColor: t.colors.hairline,
  },
  logoutBtn: {
    paddingVertical: t.space.s,
    paddingHorizontal: t.space.xs,
    minHeight: 44,
    justifyContent: 'center',
  },
  scrollContent: {
    padding: t.space.l,
    paddingBottom: t.space.xxl,
  },
  card: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    padding: t.space.l,
    marginBottom: t.space.l,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.sm,
  },
  planName: {
    marginTop: 2,
  },
  expiryText: {
    marginBottom: t.space.m,
  },
  portalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: t.space.xs,
    minHeight: 44,
  },
  portalBtnText: {
    marginLeft: 6,
  },
  section: {
    marginBottom: t.space.xl,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    padding: t.space.m,
    marginBottom: t.space.l,
    minHeight: 44,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
    gap: 12,
  },
  menuLabel: {
    flex: 1,
  },
  sectionTitle: {
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: t.space.m,
  },
  usageRow: {
    marginBottom: t.space.m,
  },
  usageLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  planCard: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    padding: t.space.l,
    marginBottom: t.space.m,
  },
  activePlanCard: {
    borderColor: t.colors.accent,
    borderWidth: 1.5,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.m,
  },
  planFeatures: {
    marginBottom: t.space.l,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  featureText: {
    marginLeft: 8,
  },
  planBtn: {
    minHeight: 44,
  },
  plansLoading: {
    marginTop: t.space.m,
  },
}))
