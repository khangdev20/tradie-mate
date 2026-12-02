import { unsupportedCoreFacade, type CoreApiClient, type OrgEntitlements } from '@tradiemate/contracts'

/** CoreApiClient for the reconciliation worker. Reads entitlements from core's internal API. */
export function createCoreClient(coreApiUrl: string, serviceToken: string): CoreApiClient {
  const base = coreApiUrl.replace(/\/$/, '')
  const headers = { authorization: `Bearer ${serviceToken}`, accept: 'application/json' }

  return {
    async getOrgEntitlements(orgId: string): Promise<OrgEntitlements> {
      const res = await fetch(`${base}/internal/orgs/${encodeURIComponent(orgId)}/entitlements`, { headers })
      if (!res.ok) throw new Error(`core entitlements ${res.status} for org ${orgId}`)
      const body = (await res.json()) as OrgEntitlements
      if (typeof body.version !== 'number' || typeof body.flags !== 'object' || body.flags === null) {
        throw new Error('core entitlements: malformed response')
      }
      return { orgId, version: body.version, flags: body.flags }
    },
    async createJobFromEnquiry() {
      throw new Error('not needed at init')
    },
    async startPayment() {
      throw new Error('not needed at init')
    },
    async sendSms() {
      throw new Error('not needed at init')
    },
    ...unsupportedCoreFacade(),
  }
}
