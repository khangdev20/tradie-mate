const BASE = process.env.NEXT_PUBLIC_BUSINESS_API_URL?.replace(/\/$/, '') ?? ''

export type PanelSession = {
  accountId: string
  profileId: string
  orgId: string
  role: 'owner' | 'manager'
  expiresAt: string
}

export class PanelApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message) }
}

const sessionEvents = new EventTarget()
const sessionCodes = new Set(['FORBIDDEN_ROLE', 'PROFILE_CHANGED'])

export function onPanelSessionChange(listener: (conflict: boolean) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<boolean>).detail)
  sessionEvents.addEventListener('session', handler)
  return () => sessionEvents.removeEventListener('session', handler)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body) headers.set('Content-Type', 'application/json')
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
    throw new PanelApiError(body?.error ?? 'Couldn’t complete the request.', response.status, code)
  }
  return response.json()
}

export const getPanelSession = () => request<PanelSession>('/v1/me')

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
