import React from 'react'
import {
  View,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'

export function SyncHealthScreen({ navigation }: any) {
  const { queue, syncQueue, clearQueue } = useOfflineQueue()
  const { isConnected, status: networkStatus } = useNetworkState()
  const { colors } = useTheme()
  const styles = useStyles()
  const isSyncing = networkStatus === 'syncing'

  const handleSyncNow = async () => {
    if (!isConnected) {
      Alert.alert('Offline', 'Connect to the internet to sync queued changes.')
      return
    }

    const result = await syncQueue(true)
    if (result.success) {
      Alert.alert('Sync complete', `${result.syncedCount} item(s) synced.`)
    } else {
      Alert.alert('Sync failed', 'Some items could not be synced. Try again shortly.')
    }
  }

  const handleClear = () => {
    Alert.alert(
      'Clear queue?',
      'This removes all unsynced local changes. Only do this if you are sure they are duplicates.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: clearQueue },
      ]
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Icon name="arrowLeft" size={24} color={colors.text} />
        </TouchableOpacity>
        <AppText variant="navTitle" style={styles.headerTitle}>Sync Health</AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statusCard}>
          {isConnected ? (
            <MaterialCommunityIcons name="wifi" size={32} color={colors.positiveDot} />
          ) : (
            <Icon name="wifiOff" size={32} color={colors.warnDot} />
          )}
          <AppText variant="subtitle" style={styles.statusTitle}>
            {isSyncing ? 'Syncing...' : isConnected ? 'Connected' : 'Offline'}
          </AppText>
          <AppText variant="body" tone="muted">
            {queue.length} item{queue.length === 1 ? '' : 's'} waiting to sync
          </AppText>
        </View>

        {queue.length === 0 ? (
          <EmptyState
            icon="sync"
            title="All synced"
            message="No pending offline changes. You're up to date."
          />
        ) : (
          queue.map((item) => (
            <View key={item.id} style={styles.queueItem}>
              <Icon name="clock" size={20} color={colors.warnDot} />
              <View style={styles.queueBody}>
                <AppText variant="body" weight="500" style={styles.queueAction}>
                  {item.action.replace(/_/g, ' ')}
                </AppText>
                <AppText variant="micro" tone="muted">
                  {new Date(item.timestamp).toLocaleString()}
                </AppText>
              </View>
            </View>
          ))
        )}

        <View style={styles.actions}>
          <Button
            label={isSyncing ? 'Syncing...' : 'Sync Now'}
            onPress={handleSyncNow}
            disabled={queue.length === 0 || isSyncing}
          />
          {queue.length > 0 && (
            <Button label="Clear queue" variant="text" onPress={handleClear} />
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
    padding: t.space.l,
    backgroundColor: t.colors.surface,
    borderBottomWidth: 1,
    borderColor: t.colors.hairline,
  },
  backBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    marginLeft: t.space.sm,
  },
  content: {
    padding: t.space.l,
    gap: t.space.m,
  },
  statusCard: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    padding: t.space.l,
    alignItems: 'center',
    gap: t.space.sm,
  },
  statusTitle: {
    marginTop: t.space.xs,
  },
  queueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    padding: t.space.m,
    gap: t.space.m,
  },
  queueBody: {
    flex: 1,
  },
  queueAction: {
    textTransform: 'capitalize',
  },
  actions: {
    marginTop: t.space.l,
    gap: t.space.m,
  },
}))
