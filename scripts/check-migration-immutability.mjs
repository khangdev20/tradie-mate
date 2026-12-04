#!/usr/bin/env node
/**
 * ADR-0046: committed drizzle migration files listed in a journal must not change
 * relative to the base ref. New migrations may be added.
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

function hash(content) {
  return createHash('sha256').update(content).digest('hex')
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

const base = resolveBaseRef()
const failures = []

for (const { journal, directory } of journals) {
  const currentJournal = JSON.parse(readFileSync(join(root, journal), 'utf8'))
  for (const entry of currentJournal.entries ?? []) {
    const tag = entry.tag
    if (!tag) continue
    const path = join(directory, `${tag}.sql`)
    const relativePath = relative(root, join(root, path))
    if (!existsSync(join(root, path))) {
      failures.push(`${relativePath}: missing on working tree but listed in ${journal}`)
      continue
    }
    const baseContent = gitShow(base, relativePath)
    if (baseContent === null) continue // new migration
    const currentContent = readFileSync(join(root, path), 'utf8')
    if (hash(baseContent) !== hash(currentContent)) {
      failures.push(`${relativePath}: content changed relative to ${base} (migrations are immutable once committed)`)
    }
  }
}

if (failures.length > 0) {
  console.error('Migration immutability check failed:')
  for (const line of failures) console.error('  ' + line)
  process.exit(1)
}

console.log(`Migration immutability passed against ${base}.`)
