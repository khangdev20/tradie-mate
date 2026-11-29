import { readFileSync } from 'node:fs'
import type { SiteDocument } from '@tradiemate/site-schema'
import type { SectionRenderContext } from '@tradiemate/site-sections'

export type BuildInput = {
  document: SiteDocument
  coreData: SectionRenderContext['coreData']
}

/**
 * Đọc input build từ file do worker ghi (đường dẫn ở env SITE_BUILD_INPUT).
 * Astro build chạy trong tiến trình con nên truyền qua file, không qua tham số.
 */
export function loadBuildInput(): BuildInput {
  const file = process.env.SITE_BUILD_INPUT
  if (!file) {
    throw new Error('SITE_BUILD_INPUT not set: worker must write the build input file first')
  }
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as BuildInput
  return { document: parsed.document, coreData: parsed.coreData ?? {} }
}
