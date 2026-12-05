import React, { useCallback, useEffect, useState } from 'react'
import {
  View,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native'
import { AppText, Button, StatusText, makeStyles, useTheme } from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'

export function IntegrationsScreen() {
  const { getEntitlement } = useEntitlements()
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [status, setStatus] = useState<any>(null)

  const xeroEnabled = getEntitlement('xeroSyncEnabled')

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.get('/integrations/xero/status') as any
      setStatus(res?.data ?? null)
    } catch {
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  const connectXero = async () => {
    if (!xeroEnabled) {
      Alert.alert('Upgrade required', 'Xero sync is available on Pro and Team plans.')
      return
    }
    setConnecting(true)
    try {
      const res = await api.get('/integrations/xero/connect') as any
      const url = res?.data?.authUrl
      if (url) {
        trackEvent('xero_connect_started')
        await Linking.openURL(url)
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to start Xero connection')
    } finally {
      setConnecting(false)
    }
  }

  const disconnectXero = async () => {
    await api.delete('/integrations/xero')
    await loadStatus()
    trackEvent('xero_disconnected')
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" style={styles.title}>Integrations</AppText>

        <View style={styles.card}>
          <View style={styles.row}>
            <AppText variant="bodyStrong">Xero Accounting</AppText>
            <StatusText
              label={status?.isConnected ? 'Connected' : 'Not connected'}
              tone={status?.isConnected ? 'positive' : 'neutral'}
            />
          </View>
          {status?.tenantName && (
            <AppText variant="caption" tone="muted" style={styles.meta}>Org: {status.tenantName}</AppText>
          )}
          {status?.lastSyncAt && (
            <AppText variant="caption" tone="muted" style={styles.meta}>
              Last sync: {new Date(status.lastSyncAt).toLocaleString('en-AU')}
            </AppText>
          )}
          {status?.isConnected ? (
            <Button label="Disconnect Xero" variant="secondary" onPress={disconnectXero} style={styles.btn} />
          ) : (
            <Button label="Connect Xero" onPress={connectXero} loading={connecting} style={styles.btn} />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { padding: t.space.ml },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.bg },
  title: { marginBottom: t.space.m },
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.control,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    padding: t.space.m,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { marginTop: t.space.s },
  btn: { marginTop: t.space.m },
}))
