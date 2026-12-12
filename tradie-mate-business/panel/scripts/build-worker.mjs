import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'dotenv'

// The adapter embeds dotenv files from both levels of the monorepo in its output.
const publicKeys = new Set(['CORE_AUTH_URL', 'PANEL_URL', 'NEXT_PUBLIC_WEB_URL'])
const envFiles = ['.env', '.env.local', ...['production', 'development', 'test'].flatMap((mode) => [
  `.env.${mode}`, `.env.${mode}.local`,
])]

for (const directory of ['.', '../..']) {
  for (const name of envFiles) {
    const file = resolve(directory, name)
    if (!existsSync(file)) continue
    const values = parse(readFileSync(file))
    if (Object.keys(values).some((key) => !publicKeys.has(key))) {
      throw new Error(`OpenNext embeds dotenv files. Build from an isolated checkout without server variables in ${file}. Supply them as Worker bindings.`)
    }
  }
}

const result = spawnSync('opennextjs-cloudflare', ['build', '--skipWranglerConfigCheck'], { stdio: 'inherit' })
if (result.error) throw result.error
if (result.status !== 0) {
  process.exitCode = result.status ?? 1
} else {
  renameSync('.open-next/worker.js', '.open-next/next-adapter.js')
  writeFileSync('.open-next/worker.js', "export { default } from '../worker.ts'\nexport * from './next-adapter.js'\n", { flag: 'wx' })
}
