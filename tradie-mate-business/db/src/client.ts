import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { z } from 'zod'
import * as schema from './schema'

export type DB = PostgresJsDatabase<typeof schema>

let database: DB | undefined

export function db(): DB {
  if (database) return database

  const result = z.string().url().regex(/^postgres(?:ql)?:\/\//).safeParse(process.env.BUSINESS_DATABASE_URL)
  if (!result.success) {
    console.error('Invalid BUSINESS_DATABASE_URL: expected a PostgreSQL URL')
    process.exit(1)
  }

  const client = postgres(result.data, { prepare: false })
  database = drizzle(client, { schema })
  return database
}
