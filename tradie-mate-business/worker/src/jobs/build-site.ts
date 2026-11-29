import { and, eq } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { sites, siteVersions } from '@tradiemate/business-db/schema'
import { build } from '@tradiemate/business-sites/build'
import { parseSiteDocument } from '@tradiemate/site-schema'
import type { BuildSiteJob } from '@tradiemate/contracts'
import type { S3Client } from '@aws-sdk/client-s3'
import { uploadDir } from '../r2'

export type BuildSiteResult = { r2Prefix: string; files: number }

/**
 * build-site (ADR-0009 / spec): load the version and build with Astro in a temporary directory,
 * then upload to R2 under sites/<site_id>/v<number>/ and point the site at that prefix.
 * build_status goes from building to succeeded, or to failed with an error. Run one build per site at a time.
 */
export async function buildSite(db: DB, s3: S3Client, job: BuildSiteJob): Promise<BuildSiteResult> {
  const { orgId, siteId, versionId, versionNumber } = job

  const [version] = await db
    .select({ document: siteVersions.document })
    .from(siteVersions)
    .where(and(eq(siteVersions.orgId, orgId), eq(siteVersions.id, versionId)))
    .limit(1)
  if (!version) throw new Error(`version ${versionId} not found`)

  await db
    .update(siteVersions)
    .set({ buildStatus: 'building', buildError: null })
    .where(and(eq(siteVersions.orgId, orgId), eq(siteVersions.id, versionId)))

  try {
    const doc = parseSiteDocument(version.document)
    const { outDir } = await build(doc, {})
    const prefix = `sites/${siteId}/v${versionNumber}/`
    const files = await uploadDir(s3, outDir, prefix)

    await db
      .update(siteVersions)
      .set({ buildStatus: 'succeeded', r2Prefix: prefix })
      .where(and(eq(siteVersions.orgId, orgId), eq(siteVersions.id, versionId)))
    await db
      .update(sites)
      .set({ publishedVersionId: versionId, status: 'live' })
      .where(and(eq(sites.orgId, orgId), eq(sites.id, siteId)))

    return { r2Prefix: prefix, files }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await db
      .update(siteVersions)
      .set({ buildStatus: 'failed', buildError: message })
      .where(and(eq(siteVersions.orgId, orgId), eq(siteVersions.id, versionId)))
    throw err
  }
}
