#!/usr/bin/env node
/**
 * ADR-0046: committed drizzle migration files listed in a journal must not change
 * relative to the base ref. New migrations may be added.
 *
 * One recorded transition is allowed (see migration-immutability-transitions.json):
 * Core 0014 eb07d71c… → a01e995d… (Neon-applied af2a1ed). No other exceptions.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const journals = [
  { journal: 'tradie-mate-api/drizzle/meta/_journal.json', directory: 'tradie-mate-api/drizzle' },
  { journal: 'tradie-mate-business/db/drizzle/meta/_journal.json', directory: 'tradie-mate-business/db/drizzle' },
]

export function hash(content) {
  return createHash('sha256').update(content).digest('hex')
}

export function loadTransitions(transitionsPath = join(root, 'scripts/migration-immutability-transitions.json')) {
  return JSON.parse(readFileSync(transitionsPath, 'utf8'))
}

export function allowedTransition(transitions, relativePath, fromHash, toHash) {
  return transitions.find((entry) => (
    entry.path === relativePath && entry.from === fromHash && entry.to === toHash
  )) ?? null
}

export function checkMigrationImmutability({
  base,
  transitions = loadTransitions(),
  readWorking = (relativePath) => readFileSync(join(root, relativePath), 'utf8'),
  readBase = (relativePath) => gitShow(base, relativePath),
  journalSpecs = journals,
  exists = (relativePath) => existsSync(join(root, relativePath)),
} = {}) {
  if (!base) throw new Error('base ref is required')
  const failures = []
  const applied = []

  for (const { journal, directory } of journalSpecs) {
    const currentJournal = JSON.parse(readWorking(journal))
    for (const entry of currentJournal.entries ?? []) {
      const tag = entry.tag
      if (!tag) continue
      const relativePath = relative(root, join(root, directory, `${tag}.sql`)).replaceAll('\\', '/')
      if (!exists(relativePath)) {
        failures.push(`${relativePath}: missing on working tree but listed in ${journal}`)
        continue
      }
      const baseContent = readBase(relativePath)
      if (baseContent === null) continue // new migration
      const currentContent = readWorking(relativePath)
      const fromHash = hash(baseContent)
      const toHash = hash(currentContent)
      if (fromHash === toHash) continue
      const transition = allowedTransition(transitions, relativePath, fromHash, toHash)
      if (transition) {
        applied.push(`${relativePath}: allowed one-time transition (${transition.reason})`)
        continue
      }
      failures.push(`${relativePath}: content changed relative to ${base} (migrations are immutable once committed)`)
    }
  }

  return { failures, applied, base }
}

function resolveBaseRef() {
  const fromEnv = process.env.MIGRATION_IMMUTABILITY_BASE?.trim()
  if (fromEnv && !/^0+$/.test(fromEnv)) {
    try {
      execFileSync('git', ['cat-file', '-e', `${fromEnv}^{commit}`], { cwd: root, stdio: 'ignore' })
      return fromEnv
    } catch {
      console.warn(`MIGRATION_IMMUTABILITY_BASE=${fromEnv} is not available locally; falling back.`)
    }
  }
  for (const candidate of ['origin/dev', 'origin/main', 'dev', 'main']) {
    try {
      execFileSync('git', ['rev-parse', '--verify', candidate], { cwd: root, stdio: 'ignore' })
      return candidate
    } catch {
      /* try next */
    }
  }
  throw new Error('Set MIGRATION_IMMUTABILITY_BASE to the PR base SHA or a base branch.')
}

function gitShow(ref, path) {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], {
      cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const base = resolveBaseRef()
  const { failures, applied } = checkMigrationImmutability({ base })
  for (const line of applied) console.log(line)
  if (failures.length > 0) {
    console.error('Migration immutability check failed:')
    for (const line of failures) console.error('  ' + line)
    process.exit(1)
  }
  console.log(`Migration immutability passed against ${base}.`)
}
