import { MMKV } from 'react-native-mmkv'
import * as Keychain from 'react-native-keychain'

const authStorage = new MMKV({
  id: 'auth-tokens',
  // Required to read credentials written by the previous app release.
  encryptionKey: 'tradie-auth-secure-key-v1',
})

const keychainOptions = {
  service: 'com.tradiemate.session',
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}
const noTradie = 'unassigned'
const resetPendingKey = 'secure_reset_pending'

type Credential = { token: string; tradieId: string | null }
type OnboardingCache = { isOnboarded: boolean; onboardingStatus: string; resumeStep: string | null }
export type SessionProfile = { id: string; orgId: string; orgName: string; role: 'owner' | 'manager' | 'tradie' }
export type ProfileContext = {
  account: { id: string; firstName: string; lastName: string }
  activeProfile: SessionProfile
  profiles: SessionProfile[]
}

let activeCredential: Credential | null = null
let pendingStorageOperation: Promise<unknown> = Promise.resolve()

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = pendingStorageOperation.then(operation)
  pendingStorageOperation = result.catch(() => {})
  return result
}

function purgeLegacyCredentials() {
  authStorage.delete('access_token')
  authStorage.delete('refresh_token')
  authStorage.delete('expires_at')
}

async function writeCredential({ token, tradieId }: Credential) {
  const username = tradieId ?? noTradie
  await Keychain.setGenericPassword(username, token, keychainOptions)
  const stored = await Keychain.getGenericPassword(keychainOptions)
  if (!stored || stored.password !== token || stored.username !== username) {
    throw new Error('Could not save the secure session')
  }
}

async function finishReset() {
  await Keychain.resetGenericPassword(keychainOptions)
  if (await Keychain.getGenericPassword(keychainOptions)) {
    throw new Error('Could not clear the secure session')
  }
  authStorage.delete(resetPendingKey)
}

export const TokenStorage = {
  loadSession: () => serialize(async (): Promise<Credential | null> => {
    if (authStorage.getBoolean(resetPendingKey)) {
      purgeLegacyCredentials()
      await finishReset()
    }
    const secure = await Keychain.getGenericPassword(keychainOptions)
    let credential: Credential | null = secure
      ? { token: secure.password, tradieId: secure.username === noTradie ? null : secure.username }
      : null

    if (!credential) {
      const accessToken = authStorage.getString('access_token')
      if (accessToken) {
        credential = { token: accessToken, tradieId: authStorage.getString('tradie_id') || null }
        await writeCredential(credential)
      }
    }
    purgeLegacyCredentials()
    return credential
  }),

  activateSession: (credential: Credential) => { activeCredential = credential },

  saveSession: (credential: Credential, firstName: string | null) => serialize(async () => {
    await writeCredential(credential)
    purgeLegacyCredentials()
    authStorage.delete(resetPendingKey)
    if (credential.tradieId) authStorage.set('tradie_id', credential.tradieId)
    else authStorage.delete('tradie_id')
    if (firstName) authStorage.set('first_name', firstName)
    else authStorage.delete('first_name')
    activeCredential = credential
  }),

  getAccessToken: () => activeCredential?.token ?? null,
  getTradieId: () => activeCredential?.tradieId ?? null,
  getFirstName: (tradieId: string | null) =>
    tradieId && authStorage.getString('tradie_id') === tradieId ? authStorage.getString('first_name') ?? null : null,

  setOnboarding: (tradieId: string, status: OnboardingCache) => {
    authStorage.set('onboarding_cache', JSON.stringify({ tradieId, ...status }))
  },
  getOnboarding: (tradieId: string | null): OnboardingCache | null => {
    try {
      const value = JSON.parse(authStorage.getString('onboarding_cache') ?? 'null')
      return tradieId && value?.tradieId === tradieId ? value : null
    } catch {
      return null
    }
  },
  setProfileContext: (context: ProfileContext) => {
    authStorage.set('profile_context', JSON.stringify(context))
  },
  getProfileContext: (tradieId: string | null): ProfileContext | null => {
    try {
      const value = JSON.parse(authStorage.getString('profile_context') ?? 'null')
      return tradieId && value?.account?.id === tradieId && value.activeProfile?.id ? value : null
    } catch {
      return null
    }
  },

  clearSession: (expectedToken?: string) => {
    if (expectedToken && activeCredential?.token !== expectedToken) return Promise.resolve()
    activeCredential = null
    return serialize(async () => {
      if (expectedToken && activeCredential?.token && activeCredential.token !== expectedToken) return
      authStorage.set(resetPendingKey, true)
      purgeLegacyCredentials()
      authStorage.delete('tradie_id')
      authStorage.delete('first_name')
      authStorage.delete('onboarding_cache')
      authStorage.delete('profile_context')
      await finishReset()
      activeCredential = null
    })
  },

  hasBiometricEnabled: () => authStorage.getBoolean('biometric_enabled') ?? false,
  setBiometricEnabled: (val: boolean) => authStorage.set('biometric_enabled', val),
}
