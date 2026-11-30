import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { MMKV } from 'react-native-mmkv'
import api, { ApiError } from '../services/apiService'
import { TokenStorage } from '../services/tokenStorage'
import { useAuthStore } from '../store/auth.store'

const storage = new MMKV({
  id: 'offline-sync-queue',
  encryptionKey: 'tradiemate-offline-key-secure' // Encrypted MMKV key usage
})

const MAX_RETRIES = 5

// Custom storage wrapper for Zustand
const zustandStorage = {
  setItem: (name: string, value: string) => {
    storage.set(name, value)
  },
  getItem: (name: string) => {
    const value = storage.getString(name)
    return value ?? null
  },
  removeItem: (name: string) => {
    storage.delete(name)
  },
}

export interface QueueItem {
  id: string
  idempotencyKey: string
  tradieId?: string
  action: 'UPDATE_STATUS' | 'CREATE_INVOICE' | 'CREATE_JOB' | 'PAY_INVOICE' | 'RECORD_CASH_PAYMENT'
  payload: any
  timestamp: string
  retryCount?: number
}

interface OfflineQueueState {
  queue: QueueItem[]
  addToQueue: (action: QueueItem['action'], payload: any) => void
  removeFromQueue: (id: string) => void
  clearQueue: () => void
  clearAccountQueue: (tradieId: string) => void
  syncQueue: () => Promise<{ success: boolean; syncedCount: number }>
}

type SyncResult = { success: boolean; syncedCount: number }
let activeSync: { token: string; result: Promise<SyncResult> } | undefined

export const useOfflineQueueStore = create<OfflineQueueState>()(
  persist(
    (set, get) => ({
      queue: [],

      addToQueue: (action, payload) => {
        const newItem: QueueItem = {
          id: Math.random().toString(36).substring(2, 15),
          tradieId: TokenStorage.getTradieId() ?? undefined,
          idempotencyKey: `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          action,
          payload,
          timestamp: new Date().toISOString(),
        }
        set((state) => ({ queue: [...state.queue, newItem] }))
      },

      removeFromQueue: (id) => {
        set((state) => ({ queue: state.queue.filter((item) => item.id !== id) }))
      },

      clearQueue: () => {
        set({ queue: [] })
      },

      clearAccountQueue: (tradieId) => {
        set((state) => ({ queue: state.queue.filter((item) => item.tradieId !== tradieId) }))
      },

      syncQueue: async () => {
        const tradieId = TokenStorage.getTradieId()
        const token = TokenStorage.getAccessToken()
        if (!tradieId || !token) return { success: false, syncedCount: 0 }
        if (activeSync?.token === token) return activeSync.result

        const queue = get().queue.filter((item) => item.tradieId === tradieId)
        if (queue.length === 0) return { success: true, syncedCount: 0 }
        const { profileContext, profileContextCurrent, profileNotice } = useAuthStore.getState()
        if (profileContext?.account.id !== tradieId || !profileContextCurrent || profileNotice === 'writePaused') {
          return { success: false, syncedCount: 0 }
        }

        const incrementRetries = (failedIds: Set<string>) => {
          set((state) => ({
            queue: state.queue.flatMap((item) => {
              if (!failedIds.has(item.id)) return [item]
              const retryCount = (item.retryCount ?? 0) + 1
              return retryCount < MAX_RETRIES ? [{ ...item, retryCount }] : []
            }),
          }))
        }

        const result = (async () => {
          try {
            const response = (await api.post('/sync', {
              queue: queue.map((item) => ({
                action: item.action,
                payload: {
                  ...item.payload,
                  timestamp: item.payload?.timestamp ?? item.timestamp,
                  localOperationId: item.id,
                },
                idempotencyKey: item.idempotencyKey,
              })),
            }, { headers: { Authorization: `Bearer ${token}` } })) as any

            if (!response?.success) return { success: false, syncedCount: 0 }
            const results = response.data?.results ?? []
            const failedIds = new Set<string>()
            let syncedCount = 0
            queue.forEach((item, index) => {
              const status = results[index]?.status
              if (status === 'SUCCESS' || status === 'SKIPPED') {
                get().removeFromQueue(item.id)
                syncedCount++
              } else {
                failedIds.add(item.id)
              }
            })
            if (failedIds.size > 0) incrementRetries(failedIds)
            return { success: failedIds.size === 0, syncedCount }
          } catch (error) {
            if (error instanceof ApiError && error.status &&
                error.status >= 400 && error.status < 500 &&
                ![401, 403, 408, 429].includes(error.status) && error.code !== 'PROFILE_ENDED') {
              incrementRetries(new Set(queue.map((item) => item.id)))
            }
            return { success: false, syncedCount: 0 }
          }
        })()
        activeSync = { token, result }
        try {
          return await result
        } finally {
          if (activeSync?.result === result) activeSync = undefined
        }
      },
    }),
    {
      name: 'offline-queue-storage',
      storage: createJSONStorage(() => zustandStorage),
    }
  )
)

export function useOfflineQueue() {
  const store = useOfflineQueueStore()
  return store
}
