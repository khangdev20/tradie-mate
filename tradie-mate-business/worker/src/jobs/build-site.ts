import { rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { and, eq, sql } from 'drizzle-orm'
import type { DB } from '@tradiemate/business-db'
import { organisationSnapshots, sites, siteVersions } from '@tradiemate/business-db/schema'
import { build } from '@tradiemate/business-sites/build'
import { parseSiteDocument } from '@tradiemate/site-schema'
import { publicOrgProfile, type BuildSiteJob } from '@tradiemate/contracts'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { S3Client } from '@aws-sdk/client-s3'
import { uploadDir } from '../r2'

export async function buildSite(db: DB, s3: S3Client, job: BuildSiteJob) {
  return withTenant(job.orgId, async () => {
    const { orgId, siteId, versionId } = job
    const versionFilter = and(eq(siteVersions.orgId, orgId), eq(siteVersions.siteId, siteId), eq(siteVersions.id, versionId))
    const siteFilter = and(eq(sites.orgId, orgId), eq(sites.id, siteId))
    const [version] = await db.select({
      document: siteVersions.document, number: siteVersions.number, lifecycleVersion: siteVersions.lifecycleVersion,
      profile: organisationSnapshots.profile,
    }).from(siteVersions)
      .innerJoin(sites, and(eq(sites.orgId, siteVersions.orgId), eq(sites.id, siteVersions.siteId)))
      .innerJoin(organisationSnapshots, and(
        eq(organisationSnapshots.orgId, siteVersions.orgId),
        eq(organisationSnapshots.version, siteVersions.lifecycleVersion),
        eq(organisationSnapshots.publicationEpoch, siteVersions.publicationEpoch), eq(organisationSnapshots.active, true),
      )).where(and(versionFilter, eq(sites.desiredVersionId, versionId)))
    if (!version) return { published: false }

    await db.update(siteVersions).set({ buildStatus: 'building', buildError: null }).where(versionFilter)
    let outDir: string | undefined
    try {
      const result = await build(parseSiteDocument(version.document), publicOrgProfile.parse(version.profile))
      outDir = result.outDir
      const prefix = `sites/${siteId}/v${version.number}/`
      const files = await uploadDir(s3, outDir, prefix)
      const published = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'storefront:' + orgId}, 0))`)
        const [snapshot] = await tx.select().from(organisationSnapshots).where(eq(organisationSnapshots.orgId, orgId))
        const current = snapshot?.active && snapshot.version === version.lifecycleVersion
          ? await tx.update(sites).set({ publishedVersionId: versionId, desiredVersionId: null, status: 'live' })
            .where(and(siteFilter, eq(sites.desiredVersionId, versionId), sql`${sites.status} <> 'archived'`))
            .returning({ id: sites.id })
          : []
        await tx.update(siteVersions).set({
          buildStatus: 'succeeded', r2Prefix: prefix, builtAt: new Date(),
          ...(current.length ? { publishedAt: new Date() } : {}),
        }).where(versionFilter)
        return current.length > 0
      })
      return { published, r2Prefix: prefix, files }
    } catch (error) {
      await db.update(siteVersions).set({ buildStatus: 'failed', buildError: 'Static build failed' }).where(versionFilter)
      throw error
    } finally {
      if (outDir) await rm(dirname(outDir), { recursive: true, force: true })
    }
  })
}
