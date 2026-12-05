import {
  enquiriesListResponseSchema,
  enquiryAcceptResponseSchema,
  enquiryDetailSchema,
  templatesListResponseSchema,
  trafficSummaryResponseSchema,
  type TrafficSummaryResponse,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

export type EnquiriesListResponse = ReturnType<typeof enquiriesListResponseSchema.parse>
export type EnquiryListItem = EnquiriesListResponse['items'][number]
export type EnquiryDetail = ReturnType<typeof enquiryDetailSchema.parse>
export type TemplatesListResponse = ReturnType<typeof templatesListResponseSchema.parse>
export type TemplateListItem = TemplatesListResponse['templates'][number]
export type { TrafficSummaryResponse }

/** Enquiries from the published site (ADR-0042 B3). Keyset paged; `messagePreview` is the first 120 chars. */
export function fetchEnquiries(cursor?: string, status?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (status) params.set('status', status)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/enquiries${qs}`, undefined, { schema: enquiriesListResponseSchema })
}

/** Full enquiry with the complete message and photos. */
export function fetchEnquiry(id: string) {
  return request(`/v1/enquiries/${id}`, undefined, { schema: enquiryDetailSchema })
}

export function acceptEnquiry(id: string, profileId: string, idempotencyKey: string) {
  return request(`/v1/enquiries/${id}/accept`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': profileId },
  }, { schema: enquiryAcceptResponseSchema, idempotencyKey })
}

/** Site traffic with a per-day visit series for the chart (ADR-0042 B3). */
export function fetchTraffic(range: '7d' | '30d' | '12m') {
  return request(`/v1/traffic?range=${encodeURIComponent(range)}`, undefined, { schema: trafficSummaryResponseSchema })
}

/** Template store: the templates the API actually has, with price and description (ADR-0042 B3). */
export function fetchTemplates() {
  return request('/v1/templates', undefined, { schema: templatesListResponseSchema })
}
