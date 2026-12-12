import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { tenantSql } from '@tradiemate/contracts/tenant-db'
import { z } from 'zod'
import * as schema from './schema'

export type DB = PostgresJsDatabase<typeof schema>
export type BusinessTransaction = Parameters<Parameters<DB['transaction']>[0]>[0]

let database: DB | undefined

export function createBusinessDatabase(url: string, options?: { max?: number; connect_timeout?: number; ssl?: 'verify-full' }): DB {
  const client = postgres(url, { prepare: false, ...options })
  return drizzle(tenantSql(client), { schema })
}

export function db(): DB {
  if (database) return database

  const result = z.string().url().regex(/^postgres(?:ql)?:\/\//).safeParse(process.env.BUSINESS_DATABASE_URL)
  if (!result.success) {
    console.error('Invalid BUSINESS_DATABASE_URL: expected a PostgreSQL URL')
    process.exit(1)
  }

  database = createBusinessDatabase(result.data)
  return database
}

export { recordSiteBuild } from './site-build'

export async function assertBusinessRole(database: DB, group: 'tm_business_runtime' | 'tm_business_worker') {
  const [role] = await database.execute<{ safe: boolean }>(sql`
    select not r.rolsuper and not r.rolbypassrls and not r.rolcreaterole and pg_has_role(r.oid, ${group}::name, 'USAGE')
      and not exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relrowsecurity and pg_has_role(r.oid, c.relowner, 'MEMBER')
      ) and not pg_has_role(r.oid, 'tm_business_lookup'::name, 'MEMBER')
      and (not pg_has_role(r.oid, 'tm_business_worker'::name, 'MEMBER') or ${group} = 'tm_business_worker') as safe
    from pg_roles r where r.rolname = current_user
  `)
  if (!role?.safe) throw new Error(`Restricted Business database role required: ${group}`)
}
