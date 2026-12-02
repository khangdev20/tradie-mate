import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../store/auth.store'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { makeStyles } from '../../theme'
import { AuthMessage } from '../../screens/auth/AuthMessage'
import { AuthNavigator } from './AuthNavigator'
import { AppNavigator } from './AppNavigator'
import { linking } from './linking'

const RootStack = createNativeStackNavigator()

export function RootNavigator() {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { isAuthenticated, tradieId, isOnboarded, restoreSession, authNavigationVersion } = useAuthStore()
  const [bootstrap, setBootstrap] = useState<'loading' | 'error' | 'ready'>('loading')

  const loadSession = useCallback(async () => {
    setBootstrap('loading')
    try {
      await restoreSession()
      setBootstrap('ready')
    } catch {
      setBootstrap('error')
    }
  }, [restoreSession])

  useEffect(() => {
    loadSession()
  }, [loadSession])

  if (bootstrap !== 'ready') {
    return (
      <View style={styles.state}>
        {bootstrap === 'loading' ? (
          <ActivityIndicator accessible accessibilityLabel={t('auth.loading')} size="large" />
        ) : (
          <>
            <AppText variant="title" accessibilityRole="header">{t('auth.storageHeading')}</AppText>
            <AuthMessage message={t('auth.storageUnavailable')} />
            <Button label={t('auth.retry')} onPress={loadSession} />
          </>
        )}
      </View>
    )
  }

  return (
    <NavigationContainer linking={linking}>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated && tradieId && isOnboarded ? (
          <RootStack.Screen name="App" component={AppNavigator} />
        ) : (
          <RootStack.Screen name="Auth" component={AuthNavigator} navigationKey={String(authNavigationVersion)} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  )
}

const useStyles = makeStyles((t) => ({
  state: { flex: 1, justifyContent: 'center', backgroundColor: t.colors.bg, padding: t.space.l, gap: t.space.m },
}))
