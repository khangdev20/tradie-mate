import type { ZodType } from 'zod'
import { meResponseSchema } from '@tradiemate/contracts/panel'

const BASE = process.env.NEXT_PUBLIC_BUSINESS_API_URL?.replace(/\/$/, '') ?? ''

export type PanelSession = {
  accountId: string
  profileId: string
  orgId: string
  role: 'owner' | 'manager'
  expiresAt: string
  /** Active organisation name from `/v1/me`; null when Core could not be reached. */
  orgName: string | null
}

export class PanelApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: unknown,
  ) { super(message) }
}

const sessionEvents = new EventTarget()
const sessionCodes = new Set(['FORBIDDEN_ROLE', 'PROFILE_CHANGED'])

export function onPanelSessionChange(listener: (conflict: boolean) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<boolean>).detail)
  sessionEvents.addEventListener('session', handler)
  return () => sessionEvents.removeEventListener('session', handler)
}

export type RequestOptions<T> = {
  /** Parse the success body with this schema; a mismatch never exposes the data. */
  schema?: ZodType<T>
  /** One key per user intent; reuse on retry of the same intent. */
  idempotencyKey?: string
  /** Draft optimistic-concurrency token. */
  ifMatch?: string
}

async function request<T>(path: string, init?: RequestInit, opts?: RequestOptions<T>): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body) headers.set('Content-Type', 'application/json')
  if (opts?.idempotencyKey) headers.set('Idempotency-Key', opts.idempotencyKey)
  if (opts?.ifMatch) headers.set('If-Match', opts.ifMatch)
  let response: Response
  try {
    response = await fetch(BASE + path, {
      ...init, credentials: 'include', cache: 'no-store', headers, signal: AbortSignal.timeout(12_000),
    })
  } catch {
    throw new PanelApiError('Couldn’t reach TradieMate Business. Try again.', 503)
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const code = typeof body?.code === 'string' ? body.code : undefined
    if (path !== '/v1/me' && (response.status === 401 || (code && sessionCodes.has(code)))) {
      sessionEvents.dispatchEvent(new CustomEvent('session', { detail: code === 'PROFILE_CHANGED' }))
    }
    throw new PanelApiError(body?.error ?? 'Couldn’t complete the request.', response.status, code, body?.details)
  }
  const json = await response.json()
  if (opts?.schema) {
    const parsed = opts.schema.safeParse(json)
    if (!parsed.success) {
      // Report the schema path only — never the response data.
      const paths = parsed.error.issues.map((issue) => issue.path.join('.'))
      throw new PanelApiError('The server response didn’t match the expected shape.', 502, 'SCHEMA_MISMATCH', { paths })
    }
    return parsed.data
  }
  return json as T
}

export async function getPanelSession(): Promise<PanelSession> {
  const me = await request('/v1/me', undefined, { schema: meResponseSchema })
  if (me.role === 'tradie') {
    throw new PanelApiError('You don’t have access', 403, 'FORBIDDEN_ROLE')
  }
  return {
    accountId: me.accountId,
    profileId: me.profileId,
    orgId: me.orgId,
    role: me.role,
    expiresAt: me.expiresAt,
    orgName: me.orgName,
  }
}

export type SiteRow = {
  id: string
  slug: string
  templateId: string
  status: 'draft' | 'live'
  publishedVersionId: string | null
  updatedAt: string
}

export function listSites() {
  return request<{ sites: SiteRow[] }>('/v1/sites')
}

export function createSite(input: { slug: string; templateId: string }, expectedProfileId: string) {
  return request<SiteRow>('/v1/sites', {
    method: 'POST', body: JSON.stringify(input), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  })
}

export function publishSite(id: string, expectedProfileId: string) {
  return request<{ versionId: string; number: number; status: string }>(`/v1/sites/${id}/publish`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  })
}

export { request }
export type { RequestOptions as ApiRequestOptions }