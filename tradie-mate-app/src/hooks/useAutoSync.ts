import { useEffect } from 'react'
import { useNetworkState } from './useNetworkState'
import { useOfflineQueueStore } from './useOfflineQueue'
import { useAuthStore } from '../store/auth.store'

export function useAutoSync() {
  const { isConnected, setStatus } = useNetworkState()
  const tradieId = useAuthStore((state) => state.isAuthenticated ? state.tradieId : null)
  const profileReady = useAuthStore((state) => state.profileContextCurrent && state.profileNotice !== 'writePaused')
  const syncQueue = useOfflineQueueStore((state) => state.syncQueue)

  useEffect(() => {
    if (isConnected && tradieId) useAuthStore.getState().refreshProfileContext()
  }, [isConnected, tradieId])

  useEffect(() => {
    if (!isConnected || !tradieId || !profileReady) return
    if (!useOfflineQueueStore.getState().queue.some((item) => item.tradieId === tradieId)) return
    setStatus('syncing')
    syncQueue().finally(() => setStatus('online'))
  }, [isConnected, tradieId, profileReady, setStatus, syncQueue])
}
