#!/usr/bin/env node
/**
 * ADR-0046: fail if workflow or test config references a non-loopback database/Redis URL.
 * Scans workflows, vitest configs, and env-guard setup files only (not *.test.ts fixtures
 * that intentionally assert rejection of remote hosts).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const skipDirs = new Set(['node_modules', 'dist', 'coverage', '.next', 'build'])
const urlPattern = /(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'`]+/gi
const loopback = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function isLoopbackUrl(value) {
  try {
    return loopback.has(new URL(value).hostname.toLowerCase())
  } catch {
    return false
  }
}

function walk(directory, predicate, files = []) {
  for (const name of readdirSync(directory)) {
    if (skipDirs.has(name)) continue
    const path = join(directory, name)
    const info = statSync(path)
    if (info.isDirectory()) walk(path, predicate, files)
    else if (predicate(path, name)) files.push(path)
  }
  return files
}

function isScannedConfig(path, name) {
  if (/\.ya?ml$/i.test(name) && path.includes(`${join(root, '.github', 'workflows')}`)) return true
  if (/^vitest\.config\.[cm]?[jt]s$/i.test(name)) return true
  if (name === 'setup-env-guard.ts' || name === 'env-guard.ts') return true
  if (path.startsWith(join(root, 'scripts')) && /\.m?js$/i.test(name)) return true
  return false
}

const files = [
  ...walk(join(root, '.github'), (path, name) => /\.ya?ml$/i.test(name)),
  ...walk(join(root, 'tradie-mate-api'), isScannedConfig),
  ...walk(join(root, 'tradie-mate-business'), isScannedConfig),
  ...walk(join(root, 'scripts'), (_path, name) => /\.m?js$/i.test(name) && name !== 'check-loopback-db-urls.mjs'),
]

const offenders = []
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(urlPattern)) {
    const raw = match[0].replace(/[,;]+$/, '')
    if (!isLoopbackUrl(raw)) {
      offenders.push(`${relative(root, file)}: ${raw}`)
    }
  }
}

if (offenders.length > 0) {
  console.error('Non-loopback database/Redis URLs are not allowed in workflows or test config:')
  for (const line of offenders) console.error('  ' + line)
  process.exit(1)
}

console.log(`Loopback database URL guard passed (${files.length} files, including ${basename(files[0] ?? 'none')}).`)
