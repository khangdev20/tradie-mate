import { storefrontSnapshot } from '@tradiemate/contracts'
import type {
  CoreApiClient,
  CreateJobFromEnquiryInput,
  OrgEntitlements,
  SendSmsInput,
  StartPaymentInput,
  SwitchProfileInput,
} from '@tradiemate/contracts'

type CoreEnvelope<T> = { success: true; data: T } | { success: false; error?: { code?: string; message?: string; details?: unknown } }

export class CoreHttpError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'CoreHttpError'
    this.status = status
    this.code = code
    this.details = details
  }
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function unwrapData<T>(res: Response, body: unknown, label: string): T {
  if (!res.ok) {
    const top = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const raw = top.error
    // Core's envelope is { error: { code, message, details } }; the public auth API uses { error: 'text', code }.
    const err = raw && typeof raw === 'object'
      ? (raw as { code?: string; message?: string; details?: unknown })
      : { message: typeof raw === 'string' ? raw : undefined, code: typeof top.code === 'string' ? top.code : undefined, details: top.details }
    throw new CoreHttpError(
      res.status,
      err?.message ?? `core ${label} ${res.status}`,
      err?.code,
      err?.details,
    )
  }

  if (body && typeof body === 'object' && 'success' in body) {
    const envelope = body as CoreEnvelope<T>
    if (envelope.success === true && 'data' in envelope) return envelope.data
  }

  // Entitlements historically returned a bare payload in some stubs.
  return body as T
}

/**
 * CoreApiClient implementation (ADR-0006 / ADR-0036).
 * Uses INTERNAL_SERVICE_TOKEN as bearer. Never logs tokens, phones, emails, or SMS bodies.
 */
export function createCoreClient(coreApiUrl: string, serviceToken: string): CoreApiClient {
  const base = coreApiUrl.replace(/\/$/, '')
  const authHeader = { authorization: `Bearer ${serviceToken}`, accept: 'application/json' }

  async function post<T>(
    path: string,
    body: unknown,
    opts?: { idempotencyKey?: string; actorProfileId?: string; requestId?: string },
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...authHeader,
      'content-type': 'application/json',
    }
    if (opts?.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey
    if (opts?.actorProfileId) headers['x-actor-profile-id'] = opts.actorProfileId
    if (opts?.requestId) headers['x-request-id'] = opts.requestId

    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3_000),
    })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  /** Fetch with one retry on network failure (not on HTTP errors). Reads are safe to repeat. */
  async function fetchRetry(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(3_000) })
    } catch {
      return fetch(url, { ...init, signal: AbortSignal.timeout(3_000) })
    }
  }

  function withQuery(path: string, query?: Record<string, string | number | boolean | undefined>): string {
    if (!query) return path
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
    const qs = params.toString()
    return qs ? `${path}?${qs}` : path
  }

  async function get<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    const res = await fetchRetry(`${base}${withQuery(path, query)}`, { headers: authHeader })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  async function put<T>(
    path: string,
    body: unknown,
    opts: { idempotencyKey: string; actorProfileId?: string; requestId?: string },
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...authHeader,
      'content-type': 'application/json',
      'idempotency-key': opts.idempotencyKey,
    }
    if (opts.actorProfileId) headers['x-actor-profile-id'] = opts.actorProfileId
    if (opts.requestId) headers['x-request-id'] = opts.requestId
    const res = await fetch(`${base}${path}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3_000),
    })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  const org = (orgId: string) => `/internal/orgs/${encodeURIComponent(orgId)}`

  return {
    async getStorefrontStatus(orgId) {
      const path = `/internal/orgs/${encodeURIComponent(orgId)}/storefront-status`
      const res = await fetch(`${base}${path}`, { headers: authHeader, cache: 'no-store', signal: AbortSignal.timeout(2_000) })
      const result = unwrapData<{ active: boolean; publicationEpoch: number }>(res, await readJson(res), path)
      if (typeof result?.active !== 'boolean' || !Number.isSafeInteger(result.publicationEpoch)) throw new Error('Invalid Core storefront status')
      return result
    },
    async getStorefrontSnapshot(orgId) {
      return storefrontSnapshot.parse(await get(`/internal/orgs/${encodeURIComponent(orgId)}/storefront-snapshot`))
    },
    async listActiveOrgs(cursor) {
      return get('/internal/orgs/storefront-directory', { cursor })
    },
    async getOrgEntitlements(orgId: string): Promise<OrgEntitlements> {
      const data = await get<OrgEntitlements>(`/internal/orgs/${encodeURIComponent(orgId)}/entitlements`)
      if (typeof data.version !== 'number' || typeof data.flags !== 'object' || data.flags === null) {
        throw new Error('core entitlements: malformed response')
      }
      return { orgId, version: data.version, flags: data.flags }
    },

    async createJobFromEnquiry(input: CreateJobFromEnquiryInput) {
      const { orgId, idempotencyKey, ...body } = input
      return post(`/internal/orgs/${encodeURIComponent(orgId)}/jobs/from-enquiry`, body, { idempotencyKey })
    },

    async startPayment(input: StartPaymentInput) {
      const { orgId, idempotencyKey, ...body } = input
      return post(`/internal/orgs/${encodeURIComponent(orgId)}/payments/start`, body, { idempotencyKey })
    },

    async sendSms(input: SendSmsInput) {
      // Never put phone/body into logs. Body is sent only on the wire.
      return post(
        `/internal/orgs/${encodeURIComponent(input.orgId)}/sms`,
        { to: input.to, body: input.body, purpose: input.purpose },
        { idempotencyKey: input.idempotencyKey },
      )
    },

    // —— Facade reads ——
    listCustomers: (orgId, query) => get(`${org(orgId)}/customers`, query),
    getCustomer: (orgId, customerId) => get(`${org(orgId)}/customers/${encodeURIComponent(customerId)}`),
    listCustomerJobs: (orgId, customerId, query) => get(`${org(orgId)}/customers/${encodeURIComponent(customerId)}/jobs`, query),
    getPaymentsSummary: (orgId) => get(`${org(orgId)}/payments/summary`),
    listInvoices: (orgId, query) => get(`${org(orgId)}/payments/invoices`, query),
    getReports: (orgId, query) => get(`${org(orgId)}/reports`, query),
    getOverview: (orgId) => get(`${org(orgId)}/overview`),
    getSchedule: (orgId, query) => get(`${org(orgId)}/schedule`, query),
    getQuotesSummary: (orgId) => get(`${org(orgId)}/quotes/summary`),
    listQuotes: (orgId, query) => get(`${org(orgId)}/quotes`, query),
    getReviewsSummary: (orgId) => get(`${org(orgId)}/reviews/summary`),
    listReviews: (orgId, query) => get(`${org(orgId)}/reviews`, query),
    getPanelContext: (accountId, query) =>
      get(`/internal/accounts/${encodeURIComponent(accountId)}/panel-context`, query),

    // —— Facade writes (Idempotency-Key on every call) ——
    updateCustomerNotes: (orgId, customerId, notes, idempotencyKey, ctx) =>
      put(`${org(orgId)}/customers/${encodeURIComponent(customerId)}/notes`, { notes }, { idempotencyKey, ...ctx }),
    assignJob: (orgId, jobId, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/jobs/${encodeURIComponent(jobId)}/assignment`, body, { idempotencyKey, ...ctx }),
    nudgeQuotes: (orgId, idempotencyKey, ctx) => post(`${org(orgId)}/quotes/nudge`, {}, { idempotencyKey, ...ctx }),
    replyToReview: (orgId, reviewId, reply, idempotencyKey, ctx) =>
      put(`${org(orgId)}/reviews/${encodeURIComponent(reviewId)}/reply`, { reply }, { idempotencyKey, ...ctx }),
    remindInvoice: (orgId, invoiceId, idempotencyKey, ctx) =>
      post(`${org(orgId)}/payments/invoices/${encodeURIComponent(invoiceId)}/remind`, {}, { idempotencyKey, ...ctx }),

    /**
     * Forward the user's own credential to core's public POST /auth/profile.
     * The service token is deliberately not used: core switches the profile of the presented session.
     */
    async switchProfile(input: SwitchProfileInput) {
      const headers: Record<string, string> = { accept: 'application/json', 'content-type': 'application/json' }
      if (input.kind === 'bearer') headers.authorization = `Bearer ${input.credential}`
      else headers.cookie = input.credential
      const res = await fetch(`${base}/auth/profile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ profileId: input.profileId }),
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
      })
      const json = await readJson(res)
      return unwrapData(res, json, '/auth/profile')
    },
  }
}
