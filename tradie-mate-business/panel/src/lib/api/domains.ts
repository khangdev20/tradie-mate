import { z } from 'zod'
import {
  domainSchema,
  domainsListResponseSchema,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

export type Domain = z.infer<typeof domainSchema>
export type DomainsList = z.infer<typeof domainsListResponseSchema>

export function fetchDomains(siteId: string) {
  return request(`/v1/sites/${siteId}/domains`, undefined, { schema: domainsListResponseSchema })
}

export function createDomain(siteId: string, hostname: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/sites/${siteId}/domains`, {
    method: 'POST', body: JSON.stringify({ hostname }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: domainSchema, idempotencyKey })
}

export function verifyDomain(siteId: string, domainId: string, expectedProfileId: string) {
  return request(`/v1/sites/${siteId}/domains/${domainId}/verify`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: domainSchema })
}

export function setPrimaryDomain(siteId: string, domainId: string, expectedProfileId: string) {
  return request(`/v1/sites/${siteId}/domains/${domainId}/primary`, {
    method: 'PUT', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: domainSchema })
}

export function removeDomain(siteId: string, domainId: string, expectedProfileId: string) {
  return request(`/v1/sites/${siteId}/domains/${domainId}`, {
    method: 'DELETE', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: domainSchema })
}