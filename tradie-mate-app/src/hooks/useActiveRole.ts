import { useAuthStore } from '../store/auth.store'
import type { SessionProfile } from '../services/tokenStorage'

/** Role of the active session profile, or null before the profile is known. The API still decides. */
export function useActiveRole(): SessionProfile['role'] | null {
  return useAuthStore((state) => state.profileContext?.activeProfile?.role ?? null)
}
