/**
 * db-verify — xác nhận DATABASE_URL hiện tại kết nối được và schema đã sẵn sàng.
 *
 * Dùng sau khi đổi DATABASE_URL sang Managed Postgres mới:
 *   npm run db:verify
 *
 * Nó kiểm tra:
 *   1. Kết nối được tới DATABASE_URL và DIRECT_DATABASE_URL.
 *   2. gen_random_uuid() chạy được (mọi migration đều dựa vào nó).
 *   3. Các bảng lõi tồn tại (migration đã chạy).
 */
import postgres from 'postgres'
import { env } from '../src/config/env'

const CORE_TABLES = [
  'tradies',
  'tradie_auth_methods',
  'customers',
  'jobs',
  'invoices',
  'subscription_plans',
]

async function checkUrl(label: string, url: string) {
  const sql = postgres(url, { max: 1, prepare: false })
  try {
    const [{ version }] = await sql<{ version: string }[]>`select version()`
    console.log(`✓ ${label}: connected — ${version.split(',')[0]}`)

    const [{ uuid }] = await sql<{ uuid: string }[]>`select gen_random_uuid() as uuid`
    console.log(`✓ ${label}: gen_random_uuid() works — ${uuid}`)
    return sql
  } catch (err: any) {
    console.error(`✗ ${label}: FAILED — ${err.message}`)
    await sql.end()
    throw err
  }
}

async function main() {
  console.log('🔍 Verifying database connection and schema...\n')

  const sql = await checkUrl('DATABASE_URL (pooled)', env.DATABASE_URL)
  const direct = await checkUrl('DIRECT_DATABASE_URL (direct)', env.DIRECT_DATABASE_URL)

  // Check core tables exist
  const rows = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_name = any(${sql.array(CORE_TABLES)})
  `
  const found = new Set(rows.map((r) => r.table_name))
  const missing = CORE_TABLES.filter((t) => !found.has(t))

  console.log('')
  if (missing.length === 0) {
    console.log(`✓ All ${CORE_TABLES.length} core tables present — migrations are applied.`)
    console.log('\n✅ Database is ready. You can run the app against this DATABASE_URL.')
  } else {
    console.log(`⚠️  Missing tables: ${missing.join(', ')}`)
    console.log('   Run `npm run db:migrate` against this database first.')
  }

  await sql.end()
  await direct.end()
  process.exit(missing.length === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('\n❌ Verification failed:', err.message)
  process.exit(1)
})
