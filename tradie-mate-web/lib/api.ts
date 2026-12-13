const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'

/** A non-2xx API answer; `status` lets callers tell "not found" from "try again". */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(body?.error?.message || `Request failed: ${res.status}`, res.status, body?.error?.code)
  }
  const json = await res.json()
  return json.data as T
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.error?.message || `Request failed: ${res.status}`)
  }
  const json = await res.json()
  return json.data as T
}
