// Browser helpers for calling TradieMate Core with the session cookie.
// Shared by the sign-in form and the sign-up wizard (ADR-0019, ADR-0056).

/** Normalises 04XX XXX XXX / +614XXXXXXXX to E.164, or null if it is not an Australian mobile. */
export function australianMobile(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, '')
  const number = compact.startsWith('04') ? `+61${compact.slice(1)}` : compact
  return /^\+614\d{8}$/.test(number) ? number : null
}

/** +61412345678 → "0412 345 678" for display. */
export function nationalMobile(e164: string) {
  const digits = `0${e164.replace(/^\+61/, '')}`
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
}

/** Friendly copy for a 429, using Retry-After (seconds) when Core sends it. */
export function retryAfterMessage(response: Response) {
  const seconds = Number(response.headers.get('retry-after'))
  return seconds > 0
    ? `Too many attempts. Try again in ${Math.ceil(seconds)} seconds.`
    : 'Too many attempts. Wait a moment and try again.'
}

/** Reads `{ error: { code, message } }`, `{ error, code }` and Better Auth's `{ code, message }`. */
export function errorDetails(body: unknown): { code?: string; message?: string } {
  if (!body || typeof body !== 'object') return {}
  const record = body as Record<string, unknown>
  const error = record.error
  if (error && typeof error === 'object') {
    const nested = error as Record<string, unknown>
    return {
      code: typeof nested.code === 'string' ? nested.code : undefined,
      message: typeof nested.message === 'string' ? nested.message : undefined,
    }
  }
  return {
    code: typeof record.code === 'string' ? record.code : undefined,
    message: typeof error === 'string' ? error : typeof record.message === 'string' ? record.message : undefined,
  }
}

export class CoreError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'CoreError'
  }
}

interface CoreRequest {
  method?: 'GET' | 'POST'
  /** JSON body (sets Content-Type: application/json) */
  json?: unknown
  /** Multipart body (the browser sets the boundary) */
  form?: FormData
  timeoutMs?: number
}

/**
 * Calls Core with `credentials: 'include'`. Resolves with the parsed body for 2xx.
 * Throws CoreError with friendly copy (status 0 = network or timeout); callers can
 * switch on `code` for specific messages.
 */
export async function coreFetch<T = unknown>(url: string, { method = 'GET', json, form, timeoutMs = 15_000 }: CoreRequest = {}) {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers: json === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (failure) {
    if (failure instanceof DOMException && failure.name === 'TimeoutError') {
      throw new CoreError('That took too long. Check your connection and try again.', 0, 'TIMEOUT')
    }
    throw new CoreError('Couldn’t reach TradieMate. Check your connection and try again.', 0, 'NETWORK')
  }
  const body: unknown = await response.json().catch(() => null)
  if (response.status === 429) throw new CoreError(retryAfterMessage(response), 429, 'RATE_LIMITED')
  if (!response.ok) {
    const { code } = errorDetails(body)
    const message = response.status >= 500
      ? 'TradieMate is temporarily unavailable. Try again shortly.'
      : 'That didn’t work. Try again.'
    throw new CoreError(message, response.status, code)
  }
  return body as T
}
