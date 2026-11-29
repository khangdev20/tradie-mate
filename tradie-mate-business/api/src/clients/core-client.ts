import type { CoreApiClient, OrgEntitlements } from '@tradiemate/contracts'

/**
 * CoreApiClient implementation: read from the core internal API using INTERNAL_SERVICE_TOKEN as a bearer token
 * (ADR-0006/0007). Business has read-only access to core data.
 *
 * Only getOrgEntitlements is used at initialization. Job and payment support comes later.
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
