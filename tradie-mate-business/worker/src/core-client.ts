import { storefrontSnapshot, unsupportedCoreFacade, type CoreApiClient, type OrgEntitlements } from '@tradiemate/contracts'

/** CoreApiClient for the reconciliation worker. Reads entitlements from core's internal API. */
export function createCoreClient(coreApiUrl: string, serviceToken: string): CoreApiClient {
  const base = coreApiUrl.replace(/\/$/, '')
  const headers = { authorization: `Bearer ${serviceToken}`, accept: 'application/json' }

  async function read<T>(path: string): Promise<T> {
    const res = await fetch(`${base}${path}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(3_000) })
    if (!res.ok) throw new Error(`Core storefront returned ${res.status}`)
    const body = await res.json() as { success?: boolean; data?: T }
    if (body.success !== true || body.data === undefined) throw new Error('Invalid Core storefront response')
    return body.data
  }

  return {
    async listActiveOrgs(cursor) {
      const path = '/internal/orgs/storefront-directory'
      return read(cursor ? `${path}?cursor=${encodeURIComponent(cursor)}` : path)
    },
    async getStorefrontSnapshot(orgId) {
      return storefrontSnapshot.parse(await read(`/internal/orgs/${encodeURIComponent(orgId)}/storefront-snapshot`))
    },
    async getOrgEntitlements(orgId: string): Promise<OrgEntitlements> {
      return read(`/internal/orgs/${encodeURIComponent(orgId)}/entitlements`)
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
