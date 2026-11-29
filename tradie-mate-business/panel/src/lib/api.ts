/**
 * Panel client for the business API. Sends the Better Auth cookie with credentials:'include'.
 * The panel stores no token and has no database access. A 401 requires signing in again through core.
 */

const BASE = process.env.NEXT_PUBLIC_BUSINESS_API_URL ?? ''

export class Unauthorized extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  })
  if (res.status === 401) throw new Unauthorized('Not signed in')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string }
    throw new Error(body.error ?? `Request failed (${res.status})`)
  }
  return (await res.json()) as T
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

export function createSite(input: { slug: string; templateId: string }) {
  return request<SiteRow>('/v1/sites', { method: 'POST', body: JSON.stringify(input) })
}

export function publishSite(id: string) {
  return request<{ versionId: string; number: number; status: string }>(
    `/v1/sites/${id}/publish`,
    { method: 'POST' },
  )
}
