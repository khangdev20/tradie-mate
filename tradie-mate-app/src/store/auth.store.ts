import { create } from 'zustand'
import { TokenStorage, type ProfileContext } from '../services/tokenStorage'
import api, { ApiError } from '../services/apiService'
import { i18n } from '../i18n'
import { BiometricService } from '../services/biometrics'
import { signInWithGoogle, signOutGoogle } from '../services/auth/googleAuth'
import { signInWithApple } from '../services/auth/appleAuth'
import { unregisterDeviceForPushNotifications } from '../services/notifications'

type AuthProvider = 'phone' | 'google' | 'apple' | 'email'
type ProfileNotice = 'changed' | 'writePaused'

interface RegisterData {
  first_name: string
  last_name: string
  trade_type: "PLUMBER" | "ELECTRICIAN" | "CARPENTER" | "HVAC" | "PAINTER" | "TILER" | "ROOFER" | "OTHER"
  abn?: string
}

interface EmailRegisterData extends Partial<RegisterData> {
  email: string
  password: string
  name: string
  /** Australian mobile, with or without +61. Verified afterwards by code (attach mode). */
  phone: string
}

interface SignInResponse {
  access_token: string
  tradie_id: string | null
  first_name?: string | null
  is_new_user: boolean
}

interface AuthState {
  // State
  needsReauth: boolean
  authNavigationVersion: number
  tradieId: string | null
  firstName: string | null
  isLoading: boolean
  isAuthenticated: boolean
  error: string | null
  activeProvider: AuthProvider | null
  profileContext: ProfileContext | null
  profileContextCurrent: boolean
  profileNotice: ProfileNotice | null

  // Onboarding State
  isOnboarded: boolean
  onboardingStatus: string | null
  resumeStep: string | null
  onboardingBlockers: string[]
  requiredDocuments: string[]
  uploadedDocuments: Array<{ doc_type: string; status: string; expires_at?: string }>

  // Actions
  sendOtp: (phone: string) => Promise<void>
  /** With a session this attaches the number to the signed-in account (sign up). Without one it signs in. */
  verifyOtp: (phone: string, otp: string) => Promise<{
    is_new_user: boolean
    tradie_id: string | null
  }>
  
  loginWithGoogle: () => Promise<{ is_new_user: boolean; tradie_id: string | null }>
  loginWithApple: () => Promise<{ is_new_user: boolean; tradie_id: string | null }>
  
  loginWithEmail: (email: string, password: string) => Promise<void>
  registerWithEmail: (data: EmailRegisterData) => Promise<void>
  forgotPassword: (email: string) => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>

  register: (data: RegisterData) => Promise<void>
  submitOnboardingProfile: (data: any) => Promise<void>
  uploadOnboardingDocument: (docType: string, file: any) => Promise<void>
  fetchOnboardingStatus: () => Promise<void>
  restoreSession: () => Promise<void>
  refreshProfileContext: (notice?: ProfileNotice) => Promise<void>
  clearProfileNotice: () => void
  expireSession: (token: string) => Promise<void>
  logout: () => Promise<void>
  clearError: () => void
}

const unwrapApiData = <T = any>(response: any): T => {
  if (response && typeof response === 'object' && 'success' in response && 'data' in response) {
    return response.data as T
  }
  return response as T
}

const normalisePhone = (phone: string) => (phone.startsWith('0') ? '+61' + phone.slice(1) : phone)

/** OTP routes are public, so the interceptor adds no token. Attach mode sends the session on purpose. */
function attachHeaders(): { headers: { Authorization: string } } | undefined {
  const token = TokenStorage.getAccessToken()
  return token && useAuthStore.getState().isAuthenticated
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined
}

const signedOutState = {
  tradieId: null,
  firstName: null,
  isAuthenticated: false,
  activeProvider: null,
  profileContext: null,
  profileContextCurrent: false,
  profileNotice: null,
  isOnboarded: false,
  onboardingStatus: null,
  resumeStep: null,
  onboardingBlockers: [],
  requiredDocuments: [],
  uploadedDocuments: [],
}

export const useAuthStore = create<AuthState>((set, get) => {
  let inFlight: { token: string; notice?: ProfileNotice; request: Promise<void> } | undefined

  async function acceptSignIn(result: SignInResponse, provider: AuthProvider) {
    const tradieId = result.tradie_id
    if (!result.access_token) throw new Error('Sign-in could not be completed.')
    try {
      await TokenStorage.saveSession({ token: result.access_token, tradieId }, result.first_name ?? null)
    } catch {
      throw new ApiError(i18n.t('auth.storageSaveFailed', { ns: 'common' }), undefined, 'SECURE_STORAGE_UNAVAILABLE')
    }
    set({
      ...signedOutState,
      ...TokenStorage.getOnboarding(tradieId),
      profileContext: TokenStorage.getProfileContext(tradieId),
      tradieId,
      firstName: result.first_name ?? null,
      isAuthenticated: true,
      needsReauth: false,
      activeProvider: provider,
    })
    if (tradieId) await Promise.all([get().fetchOnboardingStatus(), get().refreshProfileContext()])
    return { is_new_user: result.is_new_user, tradie_id: tradieId }
  }

  return {
    ...signedOutState,
    isLoading: false,
    error: null,
    needsReauth: false,
    authNavigationVersion: 0,

    refreshProfileContext: (notice) => {
      const token = TokenStorage.getAccessToken()
      const tradieId = TokenStorage.getTradieId()
      if (!token || !tradieId) return Promise.resolve()
      if (inFlight?.token === token) {
        if (notice === 'writePaused') {
          inFlight.notice = notice
          set({ profileNotice: notice, profileContextCurrent: false })
        } else if (!inFlight.notice) inFlight.notice = notice
        return inFlight.request
      }
      set({ profileContextCurrent: false, ...(notice === 'writePaused' && { profileNotice: notice }) })
      const fetchContext = async () => {
        try {
          const context = unwrapApiData<ProfileContext>(await api.get('/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          }))
          if (TokenStorage.getAccessToken() !== token || get().tradieId !== tradieId) return
          if (context?.account?.id !== tradieId || !context.activeProfile?.id) {
            throw new Error('Invalid profile context')
          }
          const previous = get().profileContext?.activeProfile.id
          const pendingNotice = inFlight?.token === token ? inFlight.notice : undefined
          TokenStorage.setProfileContext(context)
          set({
            profileContext: context,
            profileContextCurrent: true,
            profileNotice: pendingNotice === 'writePaused' || get().profileNotice === 'writePaused'
              ? 'writePaused'
              : (previous && previous !== context.activeProfile.id) || (!previous && pendingNotice === 'changed')
                ? 'changed' : get().profileNotice,
          })
        } catch {
          if (TokenStorage.getAccessToken() === token) {
            set((state) => ({
              profileContextCurrent: false,
              profileNotice: state.profileNotice ?? (inFlight?.token === token ? inFlight.notice ?? null : null),
            }))
          }
        } finally {
          if (inFlight?.token === token) inFlight = undefined
        }
      }
      const request = Promise.resolve().then(fetchContext)
      inFlight = { token, notice, request }
      return request
    },

    clearProfileNotice: () => set({ profileNotice: null }),

    sendOtp: async (phone) => {
      set({ isLoading: true, error: null })
      try {
        await api.post('/auth/otp/send', { phone: normalisePhone(phone) }, attachHeaders())
      } finally {
        set({ isLoading: false })
      }
    },

    verifyOtp: async (phone, otp) => {
      set({ isLoading: true, error: null })
      try {
        const attach = attachHeaders()
        const result = unwrapApiData<SignInResponse>(
          await api.post('/auth/otp/verify', { phone: normalisePhone(phone), otp }, attach),
        )
        // Attach keeps the account's sign-in method; acceptSignIn then refreshes onboarding and the profile.
        return await acceptSignIn(result, attach ? get().activeProvider ?? 'email' : 'phone')
      } finally {
        set({ isLoading: false })
      }
    },

    loginWithGoogle: async () => {
      set({ isLoading: true, error: null })
      try {
        const { idToken } = await signInWithGoogle()
        const result = unwrapApiData<SignInResponse>(await api.post('/auth/social', { provider: 'google', idToken }))
        return await acceptSignIn(result, 'google')
      } catch (err: any) {
        if (err.code === 'SIGN_IN_CANCELLED') return { is_new_user: false, tradie_id: null }
        set({ error: err.message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    loginWithApple: async () => {
      set({ isLoading: true, error: null })
      try {
        const { identityToken } = await signInWithApple()
        const result = unwrapApiData<SignInResponse>(await api.post('/auth/social', { provider: 'apple', idToken: identityToken }))
        return await acceptSignIn(result, 'apple')
      } catch (err: any) {
        if (err.code === '1001') return { is_new_user: false, tradie_id: null } // user cancelled
        set({ error: err.message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    loginWithEmail: async (email, password) => {
      set({ isLoading: true, error: null })
      try {
        const result = unwrapApiData<SignInResponse>(await api.post('/auth/email/login', { email, password }))
        await acceptSignIn(result, 'email')
      } catch (err: any) {
        const limited = err instanceof ApiError && err.code === 'RATE_LIMITED'
        const message = !limited ? err.message
          : err.retryAfter
            ? i18n.t('auth.tooManyTries', { ns: 'common', count: Math.max(1, Math.ceil(err.retryAfter / 60)) })
            : i18n.t('auth.loginLockedDefault', { ns: 'common' })
        set({ error: message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    registerWithEmail: async (data) => {
      set({ isLoading: true, error: null })
      try {
        const { name, email, phone, password, first_name, last_name, trade_type } = data
        const payload = {
          name,
          email,
          phone: normalisePhone(phone),
          password,
          ...(first_name && { first_name }),
          ...(last_name && { last_name }),
          ...(trade_type && { trade_type }),
        }
        const result = unwrapApiData<SignInResponse>(await api.post('/auth/email/register', payload))
        await acceptSignIn(result, 'email')
      } catch (err: any) {
        set({ error: err.message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    // forgotPassword and resetPassword rethrow and leave `error` alone: the screens show their own messages.
    forgotPassword: async (email) => {
      set({ isLoading: true })
      try {
        await api.post('/auth/email/forgot-password', { email: email.trim() })
      } finally {
        set({ isLoading: false })
      }
    },

    resetPassword: async (token, password) => {
      set({ isLoading: true })
      try {
        await api.post('/auth/email/reset-password', { token, password })
      } finally {
        set({ isLoading: false })
      }
    },

    register: async (data) => {
      // For backwards compatibility, route to completeProfile but we will use submitOnboardingProfile primarily
      await get().submitOnboardingProfile(data)
    },

    submitOnboardingProfile: async (data) => {
      set({ isLoading: true, error: null })
      try {
        const payload = {
          ...data,
          legal_consent: {
            // Must match tradie-mate-api/src/domain/legal.ts CURRENT_LEGAL_VERSIONS
            terms_version: '2026-11-29',
            privacy_version: '2026-11-29',
            disclaimer_version: '2026-11-29',
            accepted_at: new Date().toISOString(),
          }
        }
        const result = unwrapApiData(await api.post('/onboarding/profile', payload))

        const token = TokenStorage.getAccessToken()
        if (result.tradie_id && token && get().tradieId !== result.tradie_id) {
          await TokenStorage.saveSession({ token, tradieId: result.tradie_id }, get().firstName)
          set({ tradieId: result.tradie_id })
        }

        await Promise.all([get().fetchOnboardingStatus(), get().refreshProfileContext()])
      } catch (err: any) {
        set({ error: err.message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    uploadOnboardingDocument: async (docType, file) => {
      set({ isLoading: true, error: null })
      try {
        const mimeType = file.type || 'image/jpeg'

        // Step 1: request a presigned URL from the API (creates a PENDING record).
        const presign = unwrapApiData(await api.post('/documents/presign', {
          documentType: docType,
          mimeType,
          fileSize: file.size,
        }) as any)

        // Step 2: PUT the file directly to R2, bypassing the API and omitting the Authorization header.
        const blob = await (await fetch(file.uri)).blob()
        const putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: blob,
        })
        if (!putRes.ok) {
          throw new Error(`Upload to storage failed (${putRes.status})`)
        }

        // Step 3: notify the API to confirm the upload and trigger OCR.
        await api.post(`/documents/${presign.documentId}/complete`, {})

        await get().fetchOnboardingStatus()
      } catch (err: any) {
        set({ error: err.message })
        throw err
      } finally {
        set({ isLoading: false })
      }
    },

    fetchOnboardingStatus: async () => {
      const token = TokenStorage.getAccessToken()
      if (!token) return
      try {
        const result = unwrapApiData(await api.get('/onboarding/status'))
        if (TokenStorage.getAccessToken() !== token) return
        const status = {
          isOnboarded: result.can_access_app,
          onboardingStatus: result.onboarding_status,
          resumeStep: result.resume_step,
        }
        const tradieId = get().tradieId
        if (tradieId) TokenStorage.setOnboarding(tradieId, status)
        set({
          ...status,
          onboardingBlockers: result.blockers || [],
          requiredDocuments: result.required_documents || [],
          uploadedDocuments: result.documents || [],
        })
      } catch {
        // Retain the last known onboarding state when offline.
      }
    },

    restoreSession: async () => {
      const credential = await TokenStorage.loadSession()
      if (!credential) return
      if (TokenStorage.hasBiometricEnabled() && !(await BiometricService.unlock())) {
        await TokenStorage.clearSession()
        set({ needsReauth: true })
        return
      }
      TokenStorage.activateSession(credential)
      const cached = TokenStorage.getOnboarding(credential.tradieId)
      set({
        ...cached,
        profileContext: TokenStorage.getProfileContext(credential.tradieId),
        profileContextCurrent: false,
        tradieId: credential.tradieId,
        firstName: TokenStorage.getFirstName(credential.tradieId),
        isAuthenticated: true,
      })
      const refresh = Promise.all([get().fetchOnboardingStatus(), get().refreshProfileContext()])
      if (!cached) await refresh
    },

    expireSession: async (token) => {
      if (TokenStorage.getAccessToken() !== token) return
      const cleanup = TokenStorage.clearSession(token)
      set((state) => ({
        ...signedOutState,
        needsReauth: true,
        error: null,
        authNavigationVersion: state.authNavigationVersion + 1,
      }))
      await cleanup.catch(() => {})
    },

    logout: async () => {
      if (TokenStorage.getAccessToken()) {
        await unregisterDeviceForPushNotifications()
        await api.post('/auth/logout', {}).catch(() => {})
      }
      if (get().activeProvider === 'google') await signOutGoogle().catch(() => {})
      const cleanup = TokenStorage.clearSession()
      set((state) => ({
        ...signedOutState,
        needsReauth: false,
        error: null,
        authNavigationVersion: state.authNavigationVersion + 1,
      }))
      await cleanup.catch(() => {})
    },

    clearError: () => set({ error: null }),
  }
})
