import { and, eq, sql } from 'drizzle-orm'
import type { BuildSiteJob } from '@tradiemate/contracts'
import type { SiteDocument } from '@tradiemate/site-schema'
import type { BusinessTransaction } from './client'
import { sites, siteVersions } from './schema'

/** Caller must lock the site before allocating a version. */
export async function recordSiteBuild(
  tx: BusinessTransaction,
  input: {
    orgId: string
    siteId: string
    document: SiteDocument
    publicationEpoch: number
    lifecycleVersion: number
    publishedByProfileId?: string
  },
): Promise<BuildSiteJob> {
  const siteFilter = and(eq(siteVersions.orgId, input.orgId), eq(siteVersions.siteId, input.siteId))
  const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${siteVersions.number}), 0) + 1` })
    .from(siteVersions).where(siteFilter)
  const [version] = await tx.insert(siteVersions).values({ ...input, number: next })
    .returning({ id: siteVersions.id })
  await tx.update(sites).set({ desiredVersionId: version.id }).where(and(
    eq(sites.id, input.siteId), eq(sites.orgId, input.orgId),
  ))
  return { orgId: input.orgId, siteId: input.siteId, versionId: version.id, versionNumber: next }
}
