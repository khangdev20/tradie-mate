import React from 'react'
import { StatusBar, Linking, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider, useTranslation } from 'react-i18next'
import * as Sentry from '@sentry/react-native'
import { i18n } from '../i18n'
import { RootNavigator } from './navigation/RootNavigator'
import { initializeStripe } from '../services/stripe'
import {
  registerDeviceForPushNotifications,
  setupFCMHandlers,
  setupNotificationChannels,
} from '../services/notifications'
import { useAuthStore } from '../store/auth.store'
import { useAutoSync } from '../hooks/useAutoSync'
import { useOfflineQueueStore } from '../hooks/useOfflineQueue'
import { trackEvent } from '../services/analytics'
import api from '../services/apiService'
import { TokenStorage } from '../services/tokenStorage'
import { AppConfig } from '../constants/config'
import { makeStyles, ThemeProvider } from '@tradiemate/ui-native'
import { AuthMessage } from '../screens/auth/AuthMessage'
import { Button } from '@tradiemate/ui-native'
// WatermelonDB is disabled for login testing due to RN 0.85 incompatibility. Re-enable after upgrading.
// import '../offline/database'

const queryClient = new QueryClient()

import Mapbox from '@rnmapbox/maps'

Mapbox.setAccessToken(AppConfig.mapboxAccessToken)

if (AppConfig.sentryDsn) {
  Sentry.init({
    dsn: AppConfig.sentryDsn,
    environment: AppConfig.environment,
    tracesSampleRate: 0.2,
  })
}

function AppContent() {
  useAutoSync()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const activeProfileId = useAuthStore((state) => state.profileContext?.activeProfile.id)
  const previousProfile = React.useRef(activeProfileId)

  React.useEffect(() => {
    if (previousProfile.current === activeProfileId) return
    previousProfile.current = activeProfileId
    queryClient.cancelQueries().then(() => {
      if (activeProfileId) return queryClient.invalidateQueries()
      else queryClient.removeQueries()
    })
  }, [activeProfileId])

  React.useEffect(() => {
    initializeStripe().catch((error) => {
      console.warn('Stripe initialization failed:', error)
    })
  }, [])

  React.useEffect(() => {
    setupNotificationChannels().catch((error) => {
      console.warn('Notification channel setup failed:', error)
    })

    const unsubscribe = setupFCMHandlers()
    return () => unsubscribe()
  }, [])

  React.useEffect(() => {
    if (!isAuthenticated) return

    registerDeviceForPushNotifications().catch((error) => {
      console.warn('Push notification registration failed:', error)
    })

    trackEvent('app_opened')

    const token = TokenStorage.getAccessToken()
    const state = useAuthStore.getState()
    state.refreshProfileContext().then(() => {
      if (token && TokenStorage.getAccessToken() === token && useAuthStore.getState().profileContextCurrent) {
        return api.post('/payments/reconcile', {}).catch(() => {})
      }
    })
  }, [isAuthenticated])

  React.useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('integrations/xero')) {
        trackEvent('xero_connect_started', { deepLink: true })
      }
    })
    return () => sub.remove()
  }, [])

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <ProfileStatus />
      <RootNavigator />
    </>
  )
}

function ProfileStatus() {
  const { t } = useTranslation('common')
  const styles = useProfileStyles()
  const { tradieId, profileContext, profileContextCurrent, profileNotice, clearProfileNotice, refreshProfileContext } = useAuthStore()
  const hasQueuedWork = useOfflineQueueStore((state) => !!tradieId && state.queue.some((item) => item.tradieId === tradieId))
  const [retrying, setRetrying] = React.useState(false)
  if (!profileNotice) return null

  const org = profileContext?.activeProfile.orgName
  const message = profileContextCurrent && org
    ? t(profileNotice === 'writePaused' ? 'auth.profileWritePaused' : 'auth.profileChanged', { org })
    : t('auth.profileRefreshNeeded')
  const action = profileNotice === 'writePaused' && hasQueuedWork ? 'auth.profileResumeSync' : 'auth.profileNoticeDone'
  return (
    <View style={styles.notice}>
      <AuthMessage message={message} tone={profileNotice === 'writePaused' ? 'danger' : 'muted'} />
      <Button
        label={profileContextCurrent ? t(action) : t('auth.retry')}
        loading={retrying}
        onPress={async () => {
          if (profileContextCurrent) clearProfileNotice()
          else {
            setRetrying(true)
            await refreshProfileContext()
            setRetrying(false)
          }
        }}
      />
    </View>
  )
}

const useProfileStyles = makeStyles((t) => ({
  notice: { padding: t.space.m, gap: t.space.s, backgroundColor: t.colors.bg },
}))

function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            {/* Pinned to light until every screen uses components/ds; then switch to 'system'. */}
            <ThemeProvider scheme="light">
              <AppContent />
            </ThemeProvider>
          </I18nextProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

export default Sentry.wrap(App)
