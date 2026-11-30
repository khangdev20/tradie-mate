import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from '../db/schema'
import * as relations from '../db/relations'
import { env } from './env'

// Use pooled URL for queries (goes through PgBouncer)
const queryClient = postgres(env.DATABASE_URL, { prepare: false })

// Use direct URL for migrations only (bypasses PgBouncer)
export const migrationClient = postgres(env.DIRECT_DATABASE_URL, { max: 1 })

export const db = drizzle(queryClient, {
  schema: { ...schema, ...relations },
  // Query parameters can contain OTP codes, phone numbers and session tokens.
  logger: env.NODE_ENV === 'development' ? { logQuery: (query) => console.debug(query) } : false,
})

export type DB = typeof db
