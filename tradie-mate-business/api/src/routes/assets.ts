import { and, desc, eq, isNull } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { randomUUID } from 'node:crypto'
import {
  completeAssetBodySchema,
  createAssetBodySchema,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { siteAssets } from '@tradiemate/business-db/schema'
import { notFound, validation } from '../errors'
import type { AssetSigner } from '../lib/asset-signer'
import { writePanelAudit } from '../lib/audit'
import { loadOrgSite } from './sites'

export type AssetsRouteOptions = { db: DB; assetSigner: AssetSigner }

const WRITE_ROLES = ['owner', 'manager'] as const

export const assetsRoutes: FastifyPluginAsync<AssetsRouteOptions> = async (app, { db, assetSigner }) => {
  app.get('/v1/sites/:id/assets', async (request) => {
    const session = await app.requireSession(request)
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const rows = await db
      .select()
      .from(siteAssets)
      .where(and(eq(siteAssets.orgId, session.orgId), eq(siteAssets.siteId, id), isNull(siteAssets.deletedAt)))
      .orderBy(desc(siteAssets.createdAt))
      .limit(100)

    return {
      items: rows.map((r) => ({
        id: r.id,
        siteId: r.siteId,
        kind: r.kind,
        r2Key: r.r2Key,
        altText: r.altText,
        contentType: r.contentType,
        sha256: r.sha256,
        bytes: r.bytes,
        width: r.width,
        height: r.height,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: null as string | null,
    }
  })

  app.post('/v1/sites/:id/assets', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id } = request.params as { id: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const body = createAssetBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid asset input', body.error.issues)

    const assetId = randomUUID()
    const r2Key = `sites/${id}/${assetId}`
    const signed = await assetSigner.signUpload({ key: r2Key, contentType: body.data.contentType })

    const [row] = await db
      .insert(siteAssets)
      .values({
        id: assetId,
        orgId: session.orgId,
        siteId: id,
        r2Key,
        kind: body.data.kind,
        altText: body.data.altText,
        contentType: body.data.contentType,
        bytes: body.data.bytes ?? 0,
        sha256: null,
      })
      .returning({ id: siteAssets.id })

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'asset.upload_started',
      entity: 'site_asset',
      entityId: row.id,
      requestId: request.id,
    })

    return {
      assetId: row.id,
      uploadUrl: signed.uploadUrl,
      r2Key,
      expiresAt: signed.expiresAt,
    }
  })

  app.post('/v1/sites/:id/assets/:assetId/complete', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id, assetId } = request.params as { id: string; assetId: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const body = completeAssetBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid complete input', body.error.issues)

    const [existing] = await db
      .select()
      .from(siteAssets)
      .where(
        and(
          eq(siteAssets.orgId, session.orgId),
          eq(siteAssets.siteId, id),
          eq(siteAssets.id, assetId),
          isNull(siteAssets.deletedAt),
        ),
      )
      .limit(1)
    if (!existing) throw notFound('Asset not found')

    const [updated] = await db
      .update(siteAssets)
      .set({
        sha256: body.data.sha256,
        bytes: body.data.bytes,
        width: body.data.width,
        height: body.data.height,
      })
      .where(and(eq(siteAssets.orgId, session.orgId), eq(siteAssets.id, assetId)))
      .returning()

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'asset.upload_completed',
      entity: 'site_asset',
      entityId: assetId,
      requestId: request.id,
    })

    return {
      assetId: updated.id,
      uploadUrl: '',
      r2Key: updated.r2Key,
      expiresAt: new Date().toISOString(),
    }
  })

  app.delete('/v1/sites/:id/assets/:assetId', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    await app.requirePlan(session.orgId, 'website')
    const { id, assetId } = request.params as { id: string; assetId: string }
    const site = await loadOrgSite(db, session.orgId, id)
    if (!site) throw notFound('Site not found')

    const [updated] = await db
      .update(siteAssets)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(siteAssets.orgId, session.orgId),
          eq(siteAssets.siteId, id),
          eq(siteAssets.id, assetId),
          isNull(siteAssets.deletedAt),
        ),
      )
      .returning({ id: siteAssets.id })

    if (!updated) throw notFound('Asset not found')

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'asset.deleted',
      entity: 'site_asset',
      entityId: assetId,
      requestId: request.id,
    })

    return { ok: true as const, draftRevision: site.draftRevision }
  })
}
