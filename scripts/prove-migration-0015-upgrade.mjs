#!/usr/bin/env node
/**
 * ADR-0046: prove (a) old 0013 + Neon 0014 → 0015 and (b) fresh migrate end in the same schema.
 * Disposable Postgres on 127.0.0.1:55443 and :56443 only. Never touches Neon.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const drizzleDir = join(root, 'tradie-mate-api/drizzle')
const journalPath = join(drizzleDir, 'meta/_journal.json')
const file0013 = join(drizzleDir, '0013_phase_2_org_tenancy.sql')
const file0015 = join(drizzleDir, '0015_phase2_invoice_counters_cleanup.sql')
const initdb = '/opt/homebrew/bin/initdb'
const pgCtl = '/opt/homebrew/bin/pg_ctl'
const psqlBin = '/opt/homebrew/bin/psql'
const pgDump = '/opt/homebrew/bin/pg_dump'
const work = mkdtempSync(join(tmpdir(), 'tm-0015-prove-'))

const old0013 = spawnSync('git', ['show', '3d8a823:tradie-mate-api/drizzle/0013_phase_2_org_tenancy.sql'], {
  cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
}).stdout
const current0013 = readFileSync(file0013, 'utf8')
const current0014 = readFileSync(join(drizzleDir, '0014_phase_3_partner_foundation.sql'), 'utf8')
const current0015 = readFileSync(file0015, 'utf8')
const currentJournal = readFileSync(journalPath, 'utf8')

function sha(text) {
  return createHash('sha256').update(text).digest('hex')
}

console.log('0013 working tree:', sha(current0013))
console.log('0013 at 3d8a823:   ', sha(old0013))
console.log('0014 working tree:', sha(current0014), sha(current0014) === 'a01e995d171b59657eb9d1fa031969422c5f784f2b1039b9a8110f71f4c59a9c' ? '(Neon match)' : '(DIFFERS FROM NEON)')
console.log('0013 matches Neon baseline cb2261e1…:', sha(current0013) === 'cb2261e126c1a6dfd61769925e612b218ff8b06c48bf13250d673c4d0d2c18e8')

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if ((opts.allowFailure && result.status !== 0) || result.status === 0) {
    if (result.status !== 0 && !opts.allowFailure) {
      /* fall through */
    } else if (result.status === 0 || opts.allowFailure) {
      return result
    }
  }
  if (result.status !== 0 && !opts.allowFailure) {
    process.stderr.write(result.stdout ?? '')
    process.stderr.write(result.stderr ?? '')
    throw new Error(`${cmd} ${args.join(' ')} exit ${result.status}`)
  }
  return result
}

function startCluster(name, port) {
  const data = join(work, name)
  mkdirSync(data)
  run(initdb, ['-D', data, '-U', 'c1_test', '--auth-local=trust', '--auth-host=trust', '-E', 'UTF8'])
  writeFileSync(join(data, 'postgresql.conf'), `
listen_addresses = '127.0.0.1'
port = ${port}
unix_socket_directories = '${data}'
max_connections = 40
shared_buffers = 128MB
`)
  run(pgCtl, ['-D', data, '-l', join(data, 'pg.log'), 'start'])
  return { data, port }
}

function stopCluster(cluster) {
  run(pgCtl, ['-D', cluster.data, '-m', 'fast', 'stop'], { allowFailure: true })
}

function psql(url, sql) {
  return run(psqlBin, [url, '-v', 'ON_ERROR_STOP=1', '-P', 'pager=off', '-c', sql]).stdout
}

function migrate(databaseUrl) {
  run('npm', ['run', 'db:migrate', '-w', 'tradie-mate-api'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      DIRECT_DATABASE_URL: databaseUrl,
    },
  })
}

function dumpSchema(databaseUrl) {
  return run(pgDump, [databaseUrl, '--schema-only', '--no-owner', '--no-privileges', '--exclude-schema=drizzle']).stdout
}

function normalize(dump) {
  return dump
    .split('\n')
    .filter((line) => {
      if (line.startsWith('--') || line.trim() === '') return false
      // pg_dump 15+ emits per-run restrict tokens; not schema.
      if (line.startsWith('\\restrict ') || line.startsWith('\\unrestrict ')) return false
      return true
    })
    .join('\n')
}

function restoreTree() {
  writeFileSync(file0013, current0013)
  writeFileSync(file0015, current0015)
  writeFileSync(journalPath, currentJournal)
}

const upgrade = startCluster('upgrade', 55443)
const fresh = startCluster('fresh', 56443)

try {
  psql('postgres://c1_test@127.0.0.1:55443/postgres', 'CREATE DATABASE tm_core_upgrade OWNER c1_test;')
  psql('postgres://c1_test@127.0.0.1:56443/postgres', 'CREATE DATABASE tm_core_fresh OWNER c1_test;')
  const upgradeUrl = 'postgres://c1_test@127.0.0.1:55443/tm_core_upgrade'
  const freshUrl = 'postgres://c1_test@127.0.0.1:56443/tm_core_fresh'

  // (a) migrate with Neon-applied 0013/0014 only, leave a leftover staging table, then 0015
  const journalWithout0015 = JSON.parse(currentJournal)
  journalWithout0015.entries = journalWithout0015.entries.filter((e) => e.tag !== '0015_phase2_invoice_counters_cleanup')
  writeFileSync(file0013, old0013)
  writeFileSync(journalPath, JSON.stringify(journalWithout0015, null, 2) + '\n')
  rmSync(file0015)

  console.log('\n=== (a) migrate through 0014 with OLD 0013 ===')
  migrate(upgradeUrl)
  psql(upgradeUrl, `
    CREATE TABLE phase2_invoice_counters (
      org_id uuid,
      counter integer NOT NULL
    );
  `)
  console.log('Injected leftover phase2_invoice_counters')

  writeFileSync(file0013, current0013) // keep baseline restored content
  writeFileSync(file0015, current0015)
  writeFileSync(journalPath, currentJournal)
  console.log('=== (a) apply 0015 ===')
  migrate(upgradeUrl)

  const leftover = run(psqlBin, [upgradeUrl, '-P', 'pager=off', '-Atc',
    "select to_regclass('public.phase2_invoice_counters') is not null"]).stdout.trim()
  console.log('phase2_invoice_counters after 0015:', leftover)
  if (leftover !== 'f') throw new Error('0015 did not drop leftover staging table')

  // (b) fresh migrate with all current files (0013 restored + 0014 neon + 0015)
  console.log('\n=== (b) fresh migrate all current files ===')
  migrate(freshUrl)

  const dumpA = normalize(dumpSchema(upgradeUrl))
  const dumpB = normalize(dumpSchema(freshUrl))
  writeFileSync(join(work, 'upgrade.schema.sql'), dumpA)
  writeFileSync(join(work, 'fresh.schema.sql'), dumpB)
  copyFileSync(join(work, 'upgrade.schema.sql'), join(work, 'upgrade.schema.copy.sql'))

  if (dumpA !== dumpB) {
    const diff = run('diff', ['-u', join(work, 'upgrade.schema.sql'), join(work, 'fresh.schema.sql')], { allowFailure: true })
    console.error('Schema dumps differ:')
    process.stderr.write(diff.stdout ?? '')
    process.exitCode = 1
  } else {
    console.log('\nSchema dumps match: upgrade path == fresh path')
  }

  console.log('Artifacts:', work)
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  restoreTree()
  stopCluster(upgrade)
  stopCluster(fresh)
  console.log('Restored drizzle tree hashes:', sha(readFileSync(file0013, 'utf8')), sha(readFileSync(join(drizzleDir, '0014_phase_3_partner_foundation.sql'), 'utf8')))
}
