import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { SiteDocument } from '@tradiemate/site-schema'
import type { SectionRenderContext } from '@tradiemate/site-sections'

const execFileAsync = promisify(execFile)

// Root directory of the sites app (contains astro.config.mjs).
const SITES_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export type BuildResult = { outDir: string }

/**
 * build(siteDocument, coreData): the worker calls this to build a site version as static HTML.
 * Write input to a file, run `astro build` with a dedicated outDir, and return the dist path.
 * Production runs without an Astro dev server (ADR-0006).
 */
export async function build(
  siteDocument: SiteDocument,
  coreData: SectionRenderContext['coreData'] = {},
): Promise<BuildResult> {
  const work = await mkdtemp(path.join(tmpdir(), 'tm-site-'))
  const inputFile = path.join(work, 'input.json')
  const outDir = path.join(work, 'dist')
  try {
    await writeFile(inputFile, JSON.stringify({ document: siteDocument, coreData }), 'utf8')
    await execFileAsync(
      'npx',
      ['--no-install', 'astro', 'build', '--root', SITES_ROOT, '--outDir', outDir],
      { env: { ...process.env, SITE_BUILD_INPUT: inputFile }, cwd: SITES_ROOT, timeout: 60_000 },
    )
    return { outDir }
  } catch (error) {
    await rm(work, { recursive: true, force: true })
    throw error
  }
}

export type BuildSite = typeof build
