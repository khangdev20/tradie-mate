import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { tenantSql } from '@tradiemate/contracts/tenant-db'
import * as schema from '../db/schema'
import * as relations from '../db/relations'
import { env } from './env'

// Use pooled URL for queries (goes through PgBouncer)
const queryClient = postgres(env.DATABASE_URL, { prepare: false })

// Use direct URL for migrations only (bypasses PgBouncer)
export const migrationClient = postgres(env.DIRECT_DATABASE_URL, { max: 1 })

export const db = drizzle(tenantSql(queryClient), {
  schema: { ...schema, ...relations },
  // Query parameters can contain OTP codes, phone numbers and session tokens.
  logger: env.NODE_ENV === 'development' ? { logQuery: (query) => console.debug(query) } : false,
})

export type DB = typeof db
export type DbTransaction = Parameters<Parameters<DB['transaction']>[0]>[0]

export async function assertCoreRole(group: 'tm_core_runtime' | 'tm_core_worker') {
  const [role] = await db.execute<{ safe: boolean }>(sql`
    select not r.rolsuper and not r.rolbypassrls and not r.rolcreaterole
      and pg_has_role(r.oid, ${group}::name, 'USAGE')
      and not exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relrowsecurity and pg_has_role(r.oid, c.relowner, 'MEMBER')
      ) and not pg_has_role(r.oid, 'tm_core_lookup'::name, 'MEMBER')
      and not pg_has_role(r.oid, 'tm_core_lifecycle'::name, 'MEMBER')
      and (not pg_has_role(r.oid, 'tm_core_dispatch'::name, 'MEMBER') or ${group} = 'tm_core_worker') as safe
    from pg_roles r where r.rolname = current_user
  `)
  if (!role?.safe) throw new Error(`Restricted Core database role required: ${group}`)
}
