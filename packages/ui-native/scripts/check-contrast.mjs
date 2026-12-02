// Contrast gate for both palettes. Run: npm run check:contrast
// Reads the real palette source via Node's type stripping (Node >= 22.6).
import { lightPalette, darkPalette } from '../src/theme/palette.ts'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { checkPalette } = require('./contrast.js')

let failed = false
for (const [scheme, palette] of [
  ['light', lightPalette],
  ['dark', darkPalette],
]) {
  const { failures, rows, exempt } = checkPalette(palette, scheme)
  console.log(`\n${scheme} palette — WCAG 2.x contrast`)
  for (const r of rows) {
    const ok = r.ratio >= r.min
    if (!ok) failed = true
    console.log(
      `  ${ok ? 'PASS' : 'FAIL'}  ${r.kind.padEnd(8)} ${r.fg} on ${r.bg}: ${r.ratio.toFixed(2)} (min ${r.min})`,
    )
  }
  for (const e of exempt) {
    console.log(`  WARN  exempt   ${e.fg} on ${e.bg}: ${e.ratio.toFixed(2)} — ${e.reason}`)
  }
  if (failures.length) {
    failed = true
    for (const f of failures) console.error(`  ${f}`)
  }
}

if (failed) {
  console.error('\nContrast check failed.')
  process.exit(1)
}
console.log('\nContrast check passed (text >= 4.5, non-text >= 3, exemptions documented).')