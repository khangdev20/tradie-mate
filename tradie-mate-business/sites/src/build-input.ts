import { readFileSync } from 'node:fs'
import type { SiteDocument } from '@tradiemate/site-schema'
import type { SectionRenderContext } from '@tradiemate/site-sections'

export type BuildInput = {
  document: SiteDocument
  coreData: SectionRenderContext['coreData']
}

/**
 * Read build input from the worker-written file at SITE_BUILD_INPUT.
 * Astro builds run in a child process and receive input through the file instead of arguments.
 */
export function loadBuildInput(): BuildInput {
  const file = process.env.SITE_BUILD_INPUT
  if (!file) {
    throw new Error('SITE_BUILD_INPUT not set: worker must write the build input file first')
  }
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as BuildInput
  return { document: parsed.document, coreData: parsed.coreData ?? {} }
}
