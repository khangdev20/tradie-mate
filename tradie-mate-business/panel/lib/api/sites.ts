import { z } from 'zod'
import {
  createSiteResponseSchema,
  publishSiteResponseSchema,
  saveDraftResponseSchema,
  siteDetailSchema,
  siteSummarySchema,
  siteVersionsResponseSchema,
  switchTemplateResponseSchema,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

export const sitesListSchema = z.object({ sites: z.array(siteSummarySchema) })
export type SitesList = z.infer<typeof sitesListSchema>
export type SiteSummary = z.infer<typeof siteSummarySchema>
export type SiteDetail = z.infer<typeof siteDetailSchema>
export type SiteVersions = z.infer<typeof siteVersionsResponseSchema>

export function fetchSites() {
  return request('/v1/sites', undefined, { schema: sitesListSchema })
}

export function fetchSite(id: string) {
  return request(`/v1/sites/${id}`, undefined, { schema: siteDetailSchema })
}

export function fetchSiteVersions(id: string, cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/sites/${id}/versions${qs}`, undefined, { schema: siteVersionsResponseSchema })
}

export function createSite(input: { slug: string; templateId: string }, expectedProfileId: string) {
  return request('/v1/sites', {
    method: 'POST', body: JSON.stringify(input), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: createSiteResponseSchema })
}

export function publishSite(
  id: string,
  expectedProfileId: string,
  idempotencyKey: string,
  draftRevision: number,
) {
  return request(`/v1/sites/${id}/publish`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: publishSiteResponseSchema, idempotencyKey, ifMatch: String(draftRevision) })
}

export function rollbackSite(id: string, versionId: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/sites/${id}/rollback`, {
    method: 'POST', body: JSON.stringify({ versionId }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: publishSiteResponseSchema, idempotencyKey })
}

/** Body is the SiteDocument itself (not wrapped). If-Match is the known draftRevision. */
export function saveDraft(id: string, draft: unknown, revision: number, expectedProfileId: string) {
  return request(`/v1/sites/${id}/draft`, {
    method: 'PUT', body: JSON.stringify(draft), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: saveDraftResponseSchema, ifMatch: String(revision) })
}

export function switchTemplate(id: string, templateId: string, revision: number, expectedProfileId: string) {
  return request(`/v1/sites/${id}/template`, {
    method: 'PUT', body: JSON.stringify({ templateId }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: switchTemplateResponseSchema, ifMatch: String(revision) })
}
