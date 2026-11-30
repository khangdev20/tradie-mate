import 'dotenv/config'
import postgres from 'postgres'
import { parseArgs } from 'node:util'

const version = 'c1-identity-v1'
const phases = {
  accounts: `
    WITH batch AS MATERIALIZED (
      SELECT id FROM public.tradies
      WHERE $1::uuid IS NULL OR id > $1::uuid
      ORDER BY id LIMIT $2
    ), applied AS MATERIALIZED (
      SELECT id, public.ensure_personal_org_and_owner_profile(id) FROM batch ORDER BY id
    )
    SELECT count(*)::int AS processed,
      (SELECT ARRAY[id::text] FROM applied ORDER BY id DESC LIMIT 1) AS cursor
    FROM applied`,
  owners: `
    WITH batch AS MATERIALIZED (
      SELECT id, owner_id FROM public.organisations
      WHERE kind IS DISTINCT FROM 'personal' AND ($1::uuid IS NULL OR id > $1::uuid)
      ORDER BY id LIMIT $2
    ), applied AS MATERIALIZED (
      SELECT id, public.c1_sync_legacy_profile(id, owner_id, false, false) FROM batch ORDER BY id
    )
    SELECT count(*)::int AS processed,
      (SELECT ARRAY[id::text] FROM applied ORDER BY id DESC LIMIT 1) AS cursor
    FROM applied`,
  memberships: `
    WITH batch AS MATERIALIZED (
      SELECT group_id, tradie_id FROM public.tradie_group_members
      WHERE $1::uuid IS NULL OR (group_id, tradie_id) > ($1::uuid, $2::uuid)
      ORDER BY group_id, tradie_id LIMIT $3
    ), applied AS MATERIALIZED (
      SELECT group_id, tradie_id, public.c1_sync_legacy_profile(group_id, tradie_id, false, false)
      FROM batch ORDER BY group_id, tradie_id
    )
    SELECT count(*)::int AS processed,
      (SELECT ARRAY[group_id::text, tradie_id::text] FROM applied ORDER BY group_id DESC, tradie_id DESC LIMIT 1) AS cursor
    FROM applied`,
}

function readOptions() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      verify: { type: 'boolean' },
      apply: { type: 'boolean' },
      restart: { type: 'boolean' },
      'batch-size': { type: 'string', default: '5000' },
    },
  })
  if ([values['dry-run'], values.verify, values.apply].filter(Boolean).length > 1 || values.restart && !values.apply) {
    throw new Error('Choose --dry-run, --verify or --apply. --restart requires --apply.')
  }
  const batchSize = Number(values['batch-size'])
  if (!/^\d+$/.test(values['batch-size']) || batchSize < 1 || batchSize > 5000) {
    throw new Error('--batch-size must be an integer from 1 to 5000.')
  }
  return { mode: values.apply ? 'apply' : values.verify ? 'verify' : 'dry-run', batchSize, restart: values.restart }
}

async function report(sql) {
  const [counts] = await sql`
    SELECT (SELECT count(*) FROM public.tradies) AS accounts,
           (SELECT count(*) FROM public.organisations) AS organisations,
           (SELECT count(*) FROM public.organisations WHERE kind = 'personal') AS personal_orgs,
           (SELECT count(*) FROM public.organisations WHERE kind IS DISTINCT FROM 'personal') AS legacy_orgs,
           (SELECT count(*) FROM public.tradie_group_members) AS legacy_memberships,
           (SELECT count(*) FROM public.profiles) AS profiles
  `
  // The preflight also runs before 0009, so the expected-role calculation here
  // depends only on the schema alignment tables.
  const issues = await sql`
    WITH legacy_orgs AS MATERIALIZED (
      SELECT id, owner_id FROM public.organisations WHERE kind IS DISTINCT FROM 'personal'
    ), expected AS MATERIALIZED (
      SELECT id AS org_id, owner_id AS account_id, 'owner'::public.profile_role AS role FROM legacy_orgs
      UNION ALL
      SELECT o.id, m.tradie_id, (CASE m.role WHEN 'ADMIN' THEN 'manager' ELSE 'tradie' END)::public.profile_role
      FROM legacy_orgs AS o JOIN public.tradie_group_members AS m ON m.group_id = o.id
      WHERE m.tradie_id != o.owner_id AND m.role IN ('ADMIN', 'MEMBER')
    ), issues AS (
      SELECT 'duplicate_personal_orgs' AS kind, owner_id::text AS account_id, NULL::text AS org_id, true AS blocking
      FROM public.organisations WHERE kind = 'personal' GROUP BY owner_id HAVING count(*) > 1
      UNION ALL
      SELECT 'missing_personal_org', t.id::text, NULL, true FROM public.tradies AS t
      WHERE NOT EXISTS (SELECT 1 FROM public.organisations AS o WHERE o.owner_id = t.id AND o.kind = 'personal')
      UNION ALL
      SELECT 'invalid_personal_owner_profile', t.id::text, o.id::text, true
      FROM public.tradies AS t JOIN public.organisations AS o ON o.owner_id = t.id AND o.kind = 'personal'
      LEFT JOIN public.profiles AS p ON p.org_id = o.id AND p.account_id = t.id
      WHERE p.id IS NULL OR p.role != 'owner' OR p.status != 'active' OR (t.is_active AND NOT o.is_active)
      UNION ALL
      SELECT 'legacy_owner_role_conflict', m.tradie_id::text, o.id::text, true
      FROM legacy_orgs AS o JOIN public.tradie_group_members AS m ON m.group_id = o.id
      WHERE (m.role = 'OWNER') != (m.tradie_id = o.owner_id)
      UNION ALL
      SELECT 'unexpected_personal_team_membership', m.tradie_id::text, o.id::text, true
      FROM public.organisations AS o JOIN public.tradie_group_members AS m ON m.group_id = o.id
      WHERE o.kind = 'personal' AND m.tradie_id != o.owner_id
      UNION ALL
      SELECT 'legacy_profile_missing_or_conflicting', e.account_id::text, e.org_id::text, true
      FROM expected AS e LEFT JOIN public.profiles AS p ON p.org_id = e.org_id AND p.account_id = e.account_id
      WHERE p.id IS NULL OR p.status != 'active' OR p.role != e.role
      UNION ALL
      SELECT 'legacy_profile_granted_without_membership', p.account_id::text, p.org_id::text, true
      FROM public.profiles AS p JOIN legacy_orgs AS o ON o.id = p.org_id
      LEFT JOIN expected AS e ON e.org_id = p.org_id AND e.account_id = p.account_id
      WHERE p.status = 'active' AND e.account_id IS NULL
      UNION ALL
      SELECT 'auth_user_without_account', u.id, NULL, false FROM public."user" AS u
      WHERE NOT EXISTS (
        SELECT 1 FROM public.tradies AS t WHERE t.auth_user_id = CASE
          WHEN u.id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN u.id::uuid END
      )
      UNION ALL
      SELECT 'account_without_auth_user', t.id::text, NULL, false FROM public.tradies AS t
      WHERE NOT EXISTS (SELECT 1 FROM public."user" AS u WHERE u.id = t.auth_user_id::text)
      UNION ALL
      SELECT 'account_without_name', t.id::text, NULL, false FROM public.tradies AS t
      WHERE btrim(t.first_name) = '' AND btrim(t.last_name) = ''
    ), ranked AS (
      SELECT *, count(*) OVER (PARTITION BY kind) AS total,
        row_number() OVER (PARTITION BY kind ORDER BY account_id, org_id) AS sample_order
      FROM issues
    )
    SELECT kind, blocking, max(total) AS count,
      jsonb_agg(jsonb_build_object(
        CASE WHEN kind = 'auth_user_without_account' THEN 'authUserId' ELSE 'accountId' END, account_id,
        'orgId', org_id
      ) ORDER BY sample_order) AS sample
    FROM ranked WHERE sample_order <= 10 GROUP BY kind, blocking ORDER BY kind
  `
  console.log(JSON.stringify({ counts, issues }, null, 2))
  return issues.every((issue) => !issue.blocking)
}

async function checkMigration(sql) {
  const [result] = await sql`
    SELECT to_regclass('public.identity_backfill_progress') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM pg_index
        WHERE indexrelid = to_regclass('public.organisations_personal_owner_key') AND indisvalid AND indisunique
      )
      AND (
        SELECT count(*) FROM pg_trigger
        WHERE (tgrelid, tgname) IN (
          ('public.tradies'::regclass, 'c1_provision_new_tradie'),
          ('public.organisations'::regclass, 'c1_mirror_legacy_owner'),
          ('public.tradie_group_members'::regclass, 'c1_mirror_legacy_membership')
        ) AND tgenabled IN ('O', 'A')
      ) = 3 AS ready
  `
  if (!result.ready) throw new Error('Apply migration 0009 and enable its live mirrors before applying or verifying C1.')
}

async function withTransaction(sql, run) {
  await sql`BEGIN ISOLATION LEVEL READ COMMITTED`
  try {
    await sql`SET LOCAL lock_timeout = '5s'`
    await sql`SET LOCAL statement_timeout = '60s'`
    const result = await run()
    await sql`COMMIT`
    return result
  } catch (error) {
    await sql`ROLLBACK`.catch(() => {})
    throw error
  }
}

async function backfill(sql, batchSize, restart) {
  // Use one reserved direct connection for the advisory lock and all batches.
  const [lock] = await sql`SELECT pg_try_advisory_lock(1414351193, 1) AS acquired`
  if (!lock.acquired) throw new Error('Another C1 backfill is running.')
  try {
    if (restart) await sql`DELETE FROM public.identity_backfill_progress WHERE version = ${version}`

    for (const [phase, query] of Object.entries(phases)) {
      let completed = false
      while (!completed) {
        completed = await withTransaction(sql, async () => {
          const [checkpoint] = await sql`
            SELECT cursor, completed FROM public.identity_backfill_progress WHERE version = ${version} AND phase = ${phase}
          `
          if (checkpoint?.completed) return true

          const [key1, key2] = checkpoint?.cursor ?? []
          // The phase SQL is static. Values, including the cursor, are bound.
          const [batch] = await sql.unsafe(query, phase === 'memberships'
            ? [key1 ?? null, key2 ?? null, batchSize] : [key1 ?? null, batchSize])
          const done = batch.processed < batchSize
          const cursor = batch.cursor ?? checkpoint?.cursor ?? null
          await sql`
            INSERT INTO public.identity_backfill_progress (version, phase, cursor, processed, completed)
            VALUES (${version}, ${phase}, ${cursor ? sql.array(cursor, 25) : null}, ${batch.processed}, ${done})
            ON CONFLICT (version, phase) DO UPDATE SET cursor = EXCLUDED.cursor,
              processed = identity_backfill_progress.processed + EXCLUDED.processed, completed = EXCLUDED.completed
          `
          return done
        })
      }
      console.log(`Completed C1 phase: ${phase}`)
    }
  } finally {
    await sql`SELECT pg_advisory_unlock(1414351193, 1)`.catch(() => {})
  }
}

async function run() {
  const url = process.env.DIRECT_DATABASE_URL
  if (!url) throw new Error('DIRECT_DATABASE_URL is required.')
  const { mode, batchSize, restart } = readOptions()
  const db = postgres(url, { max: 1, prepare: false, max_lifetime: 0, onnotice: () => {} })
  try {
    await db`SET search_path TO pg_catalog, public`
    if (mode === 'dry-run') {
      await db.begin('isolation level repeatable read read only', report)
      return
    }
    await checkMigration(db)
    if (mode === 'apply') {
      const sql = await db.reserve()
      try {
        await backfill(sql, batchSize, restart)
      } finally {
        sql.release()
      }
    }
    const checkpoints = await db`
      SELECT phase, cursor, processed, completed FROM public.identity_backfill_progress WHERE version = ${version} ORDER BY phase
    `
    console.log(JSON.stringify({ checkpoints }, null, 2))
    const consistent = await db.begin('isolation level repeatable read read only', report)
    if (!consistent || !Object.keys(phases).every((phase) => checkpoints.some((row) => row.phase === phase && row.completed))) {
      throw new Error('C1 coverage is incomplete or has unresolved access conflicts.')
    }
    console.log('C1 coverage verified.')
  } finally {
    await db.end({ timeout: 5 })
  }
}

run().catch((error) => {
  console.error(error.code ? `C1 failed (${error.code}): ${error.message}` : `C1 failed: ${error.message}`)
  process.exitCode = 1
})
