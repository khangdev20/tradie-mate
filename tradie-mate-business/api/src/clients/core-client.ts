import type { CoreApiClient, OrgEntitlements } from '@tradiemate/contracts'

/**
 * CoreApiClient thật: đọc internal API của core bằng bearer INTERNAL_SERVICE_TOKEN
 * (ADR-0006/0007). Chỉ đọc; business không bao giờ ghi vào DB core.
 *
 * Ở init chỉ getOrgEntitlements được dùng; job/payment để cho phase sau.
 */
export function createCoreClient(coreApiUrl: string, serviceToken: string): CoreApiClient {
  const base = coreApiUrl.replace(/\/$/, '')
  const authHeader = { authorization: `Bearer ${serviceToken}`, accept: 'application/json' }

  return {
    async getOrgEntitlements(orgId: string): Promise<OrgEntitlements> {
      const res = await fetch(`${base}/internal/orgs/${encodeURIComponent(orgId)}/entitlements`, {
        headers: authHeader,
      })
      if (!res.ok) {
        throw new Error(`core entitlements ${res.status} for org ${orgId}`)
      }
      const body = (await res.json()) as OrgEntitlements
      if (typeof body.version !== 'number' || typeof body.flags !== 'object' || body.flags === null) {
        throw new Error('core entitlements: malformed response')
      }
      return { orgId, version: body.version, flags: body.flags }
    },

    async createJobFromEnquiry() {
      throw new Error('createJobFromEnquiry not needed at init (enquiry phase)')
    },
    async startPayment() {
      throw new Error('startPayment not needed at init (pay phase)')
    },
  }
}
