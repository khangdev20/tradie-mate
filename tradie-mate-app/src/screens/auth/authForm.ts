import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'

/** Keeps the national digits of an Australian mobile: "0412 345 678" and "+61 412 345 678" become "412345678". */
export function normaliseMobileInput(text: string): string {
  return text.replace(/\D/g, '').replace(/^(?:614|04)/, '4').slice(0, 9)
}

export const isValidMobile = (digits: string) => /^4[0-9]{8}$/.test(digits)

export const toE164 = (digits: string) => `+61${digits}`

export const isValidEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim())

/** True when the request never reached the server (no status, no code). */
export const isOffline = (error: unknown) =>
  error instanceof ApiError && error.status === undefined && error.code === undefined

export const waitMinutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60))

/**
 * After a sign-in that leaves onboarding unfinished, open the right step.
 * When the tradie can already use the app, RootNavigator swaps stacks, so there is nothing to do here.
 */
export function continueOnboarding(navigation: { navigate: (name: string) => void }, isNewUser = false) {
  const { isAuthenticated, isOnboarded, resumeStep } = useAuthStore.getState()
  if (!isAuthenticated || isOnboarded) return
  if (resumeStep === 'verify') navigation.navigate('VerifyMobile')
  else if (isNewUser) navigation.navigate('TradeType')
  else if (resumeStep === 'business') navigation.navigate('ABN')
  else if (resumeStep === 'tracking') navigation.navigate('DocumentUpload')
  else navigation.navigate('TradeType')
}
