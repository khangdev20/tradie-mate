import { tradies } from '../db/schema/tradies'
import type { ActiveProfile } from '../services/session-profile.service'

// Authenticated user (Better Auth). Keep only the fields the API uses.
export interface AuthedUser {
  id: string
  email: string | null
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthedUser
    tradie: typeof tradies.$inferSelect
    authSessionToken?: string
    authSession?: { id: string; userId: string }
    authProfileContext?: { accountId: string; profileId: string; orgId: string; role: ActiveProfile['role'] }
  }
  interface FastifyContextConfig {
    /** Skip bearer auth in plugins that honour it (caller is verified another way). */
    public?: boolean
    skipAuthRenewal?: boolean
    skipProfileResolution?: boolean
  }
}
