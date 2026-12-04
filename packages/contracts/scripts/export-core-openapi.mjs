import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// Prefer compiled dist; fall back to tsx-less JSON builder via dynamic import of dist.
const { buildCoreOpenApiJson } = require('../dist/core-openapi.js')
const out = join(root, 'openapi', 'core.openapi.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, buildCoreOpenApiJson())
console.log(`Wrote ${out}`)
