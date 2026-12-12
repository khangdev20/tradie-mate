#!/usr/bin/env node
/**
 * ADR-0046: run Core / Business API / Business worker tests and fail when skipped
 * tests exceed scripts/known-skipped-tests.json.
 *
 * phase-2-outbox clears leftover outbox rows itself before inserting fixtures, so the
 * full Core suite can run in one vitest process.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const allowlist = new Set(JSON.parse(readFileSync(join(root, 'scripts/known-skipped-tests.json'), 'utf8')))

const suites = [
  { name: 'core', workspace: 'tradie-mate-api' },
  { name: 'business-api', workspace: '@tradiemate/business-panel', script: 'test:server' },
  { name: 'business-worker', workspace: '@tradiemate/business-worker' },
]

function collectSkipped(report) {
  const skipped = []
  for (const suite of report.testResults ?? []) {
    for (const assertion of suite.assertionResults ?? []) {
      if (assertion.status === 'pending' || assertion.status === 'skipped') {
        const title = [...(assertion.ancestorTitles ?? []), assertion.title].filter(Boolean).join(' > ')
        skipped.push(title)
      }
    }
  }
  return skipped
}

const unexpected = []
const allSkipped = []

for (const suite of suites) {
  const directory = mkdtempSync(join(tmpdir(), `db-safety-${suite.name}-`))
  const outputFile = join(directory, 'report.json')
  writeFileSync(outputFile, '')
  // inherit stdio so CI shows progress; spawnSync timeout prevents an indefinite hang
  // if vitest leaves open handles after the suite.
  const result = spawnSync(
    'npm',
    [
      'run', suite.script ?? 'test', '-w', suite.workspace, '--',
      '--reporter=default',
      '--reporter=json',
      `--outputFile=${outputFile}`,
      '--pool=forks',
      '--fileParallelism=false',
      '--testTimeout=30000',
      '--hookTimeout=60000',
      '--teardownTimeout=15000',
    ],
    {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
      timeout: 15 * 60 * 1000,
      killSignal: 'SIGKILL',
    },
  )
  if (result.error?.code === 'ETIMEDOUT') {
    rmSync(directory, { recursive: true, force: true })
    console.error(`${suite.name} tests timed out after 15 minutes`)
    process.exit(1)
  }
  if (result.status !== 0) {
    rmSync(directory, { recursive: true, force: true })
    console.error(`${suite.name} tests failed with exit ${result.status}`)
    process.exit(result.status ?? 1)
  }
  let report
  try {
    report = JSON.parse(readFileSync(outputFile, 'utf8') || '{}')
  } catch (error) {
    rmSync(directory, { recursive: true, force: true })
    console.error(`${suite.name}: could not parse vitest JSON report: ${error.message}`)
    process.exit(1)
  }
  rmSync(directory, { recursive: true, force: true })
  const skipped = collectSkipped(report)
  allSkipped.push(...skipped.map((title) => `${suite.name}: ${title}`))
  for (const title of skipped) {
    if (!allowlist.has(title) && !allowlist.has(`${suite.name}: ${title}`)) {
      unexpected.push(`${suite.name}: ${title}`)
    }
  }
  console.log(`${suite.name}: passed=${report.numPassedTests ?? '?'} failed=${report.numFailedTests ?? '?'} skipped=${skipped.length}`)
}

if (unexpected.length > 0) {
  console.error('Unexpected skipped tests (add to scripts/known-skipped-tests.json only with ADR notes):')
  for (const title of unexpected) console.error('  ' + title)
  process.exit(1)
}

if (allSkipped.length === 0) {
  console.log('DB safety tests passed with zero skips.')
} else {
  console.log(`DB safety tests passed. Allowed skips (${allSkipped.length}):`)
  for (const title of allSkipped) console.log('  ' + title)
}
