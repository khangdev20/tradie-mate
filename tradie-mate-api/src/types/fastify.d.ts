import { tradies } from '../db/schema/tradies'

// Người dùng đã xác thực (Better Auth). Chỉ giữ các trường API thực sự dùng.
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
