import { execFile } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { SiteDocument } from '@tradiemate/site-schema'
import type { SectionRenderContext } from '@tradiemate/site-sections'

const execFileAsync = promisify(execFile)

// Thư mục gốc của app sites (chứa astro.config.mjs).
const SITES_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export type BuildResult = { outDir: string }

/**
 * build(siteDocument, coreData): worker gọi để build một site version ra HTML tĩnh.
 * Ghi input ra file, chạy `astro build` với outDir riêng, trả đường dẫn dist.
 * Không có astro dev server ở production (ADR-0006).
 */
export async function build(
  siteDocument: SiteDocument,
  coreData: SectionRenderContext['coreData'] = {},
): Promise<BuildResult> {
  const work = await mkdtemp(path.join(tmpdir(), 'tm-site-'))
  const inputFile = path.join(work, 'input.json')
  const outDir = path.join(work, 'dist')
  await writeFile(inputFile, JSON.stringify({ document: siteDocument, coreData }), 'utf8')

  await execFileAsync(
    'npx',
    ['astro', 'build', '--root', SITES_ROOT, '--outDir', outDir],
    { env: { ...process.env, SITE_BUILD_INPUT: inputFile }, cwd: SITES_ROOT },
  )

  return { outDir }
}

export type BuildSite = typeof build
