import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  allowedTransition,
  checkMigrationImmutability,
  hash,
  loadTransitions,
} from './check-migration-immutability.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const path0013 = 'tradie-mate-api/drizzle/0013_phase_2_org_tenancy.sql'
const path0014 = 'tradie-mate-api/drizzle/0014_phase_3_partner_foundation.sql'
const path0015 = 'tradie-mate-api/drizzle/0015_phase2_invoice_counters_cleanup.sql'
const path0008 = 'tradie-mate-api/drizzle/0008_schema_alignment_expand.sql'
const journal = 'tradie-mate-api/drizzle/meta/_journal.json'

const tip0013 = readFileSync(join(root, path0013), 'utf8')
const tip0014 = readFileSync(join(root, path0014), 'utf8')
const tip0015 = readFileSync(join(root, path0015), 'utf8')
const tip0008 = readFileSync(join(root, path0008), 'utf8')
const originDev0014 = execFileSync(
  'git',
  ['show', 'origin/dev:tradie-mate-api/drizzle/0014_phase_3_partner_foundation.sql'],
  { cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
)

const FROM_0014 = 'eb07d71c3fda7f44619cff4aa95ab6ff436cf1c2d2019725de856d501a3f1f85'
const TO_0014 = 'a01e995d171b59657eb9d1fa031969422c5f784f2b1039b9a8110f71f4c59a9c'

assert.equal(hash(tip0014), TO_0014)
assert.equal(hash(originDev0014), FROM_0014)

const transitions = loadTransitions()

const fixtureJournal = JSON.stringify({
  version: '7',
  dialect: 'postgresql',
  entries: [
    { idx: 8, version: '7', when: 1, tag: '0008_schema_alignment_expand', breakpoints: true },
    { idx: 13, version: '7', when: 2, tag: '0013_phase_2_org_tenancy', breakpoints: true },
    { idx: 14, version: '7', when: 3, tag: '0014_phase_3_partner_foundation', breakpoints: true },
    { idx: 15, version: '7', when: 4, tag: '0015_phase2_invoice_counters_cleanup', breakpoints: true },
  ],
}, null, 2)

function runCheck({ working = {}, baseFiles = {}, include0015InBase = false } = {}) {
  const workingMap = {
    [journal]: fixtureJournal,
    [path0008]: tip0008,
    [path0013]: tip0013,
    [path0014]: tip0014,
    [path0015]: tip0015,
    ...working,
  }
  const baseMap = {
    [journal]: fixtureJournal,
    [path0008]: tip0008,
    [path0013]: tip0013,
    [path0014]: tip0014,
    ...baseFiles,
  }
  if (!include0015InBase) delete baseMap[path0015]
  else baseMap[path0015] = tip0015

  return checkMigrationImmutability({
    base: 'test-base',
    transitions,
    readWorking: (path) => {
      if (!(path in workingMap)) throw new Error(`missing working ${path}`)
      return workingMap[path]
    },
    readBase: (path) => (path in baseMap ? baseMap[path] : null),
    exists: (path) => path in workingMap,
    journalSpecs: [{ journal, directory: 'tradie-mate-api/drizzle' }],
  })
}

describe('migration immutability transitions (ADR-0046)', () => {
  it('records only the Neon 0014 one-time transition', () => {
    assert.equal(transitions.length, 1)
    assert.equal(transitions[0].path, path0014)
    assert.equal(transitions[0].from, FROM_0014)
    assert.equal(transitions[0].to, TO_0014)
    assert.match(transitions[0].reason, /applied hash on Neon/)
  })

  it('allows the recorded 0014 transition from origin/dev hash to Neon-applied hash', () => {
    const result = runCheck({ baseFiles: { [path0014]: originDev0014 } })
    assert.deepEqual(result.failures, [])
    assert.equal(result.applied.length, 1)
    assert.match(result.applied[0], /allowed one-time transition/)
    assert.ok(allowedTransition(transitions, path0014, FROM_0014, TO_0014))
  })

  it('fails any other change to 0014', () => {
    const result = runCheck({
      working: { [path0014]: `${tip0014}\n-- not allowed\n` },
      baseFiles: { [path0014]: tip0014 },
    })
    assert.ok(result.failures.some((line) => line.includes(path0014)))
  })

  it('fails any change to 0013', () => {
    const result = runCheck({
      working: { [path0013]: `${tip0013}\n-- not allowed\n` },
      baseFiles: { [path0013]: tip0013, [path0014]: tip0014 },
    })
    assert.ok(result.failures.some((line) => line.includes(path0013)))
  })

  it('fails any change to an older migration', () => {
    const result = runCheck({
      working: { [path0008]: `${tip0008}\n-- not allowed\n` },
      baseFiles: { [path0008]: tip0008, [path0014]: tip0014 },
    })
    assert.ok(result.failures.some((line) => line.includes(path0008)))
  })

  it('passes when 0015 is added and older files are unchanged', () => {
    const result = runCheck({
      baseFiles: { [path0014]: tip0014 },
    })
    assert.deepEqual(result.failures, [])
    assert.equal(result.applied.length, 0)
  })
})
