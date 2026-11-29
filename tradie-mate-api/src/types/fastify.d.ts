import { tradies } from '../db/schema/tradies'

// Authenticated user (Better Auth). Keep only the fields the API uses.
export interface AuthedUser {
  id: string
  email: string | null
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthedUser
    tradie: typeof tradies.$inferSelect
  }
  interface FastifyContextConfig {
    /** Skip bearer auth in plugins that honour it (caller is verified another way). */
    public?: boolean
  }
}
