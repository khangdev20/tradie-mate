/**
 * Same error shape as core: { error, code, details? } (ADR-0009 / spec).
 * Core failure mapping for Facade/enquiry wiring: ADR-0036 §5.2.
 */

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN_ROLE'
  | 'FORBIDDEN_ORIGIN'
  | 'PROFILE_CHANGED'
  | 'PLAN_REQUIRED'
  | 'TEMPLATE_REQUIRED'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'CORE_UNREACHABLE'
  | 'CORE_UNAVAILABLE'
  | 'CORE_AUTH'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PRECONDITION_REQUIRED'
  | 'RATE_LIMITED'
  | 'INTERNAL'

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN_ROLE: 403,
  FORBIDDEN_ORIGIN: 403,
  PROFILE_CHANGED: 409,
  PLAN_REQUIRED: 403,
  TEMPLATE_REQUIRED: 403,
  TEMPORARILY_UNAVAILABLE: 503,
  CORE_UNREACHABLE: 503,
  CORE_UNAVAILABLE: 502,
  CORE_AUTH: 502,
  VALIDATION: 422,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PRECONDITION_REQUIRED: 428,
  RATE_LIMITED: 429,
  INTERNAL: 500,
}

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly statusCode: number
  readonly details?: unknown

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.statusCode = STATUS[code]
    this.details = details
  }

  toBody(): { error: string; code: ErrorCode; details?: unknown } {
    return this.details === undefined
      ? { error: this.message, code: this.code }
      : { error: this.message, code: this.code, details: this.details }
  }
}

export const unauthorized = (msg = 'Not signed in') => new ApiError('UNAUTHORIZED', msg)
export const forbiddenRole = (msg = 'Your role may not do this') => new ApiError('FORBIDDEN_ROLE', msg)
export const planRequired = (flag: string) =>
  new ApiError('PLAN_REQUIRED', `This needs the ${flag} plan`, { flag })
export const templateRequired = (templateId: string, priceLabel?: string) =>
  new ApiError('TEMPLATE_REQUIRED', `This template must be bought before publishing`, {
    templateId,
    price: priceLabel,
  })
export const coreUnreachable = (msg = 'Could not reach core to confirm your plan') =>
  new ApiError('CORE_UNREACHABLE', msg)
export const coreUnavailable = (msg = 'Core is temporarily unavailable') =>
  new ApiError('CORE_UNAVAILABLE', msg)
export const coreAuth = (msg = 'Core rejected the service token') =>
  new ApiError('CORE_AUTH', msg)
export const validation = (msg: string, details?: unknown) => new ApiError('VALIDATION', msg, details)
export const notFound = (msg = 'Not found') => new ApiError('NOT_FOUND', msg)
export const conflict = (msg: string, details?: unknown) => new ApiError('CONFLICT', msg, details)
/** Missing If-Match / precondition (ADR-0043 editor wiring). */
export const preconditionRequired = (msg = 'If-Match header is required') =>
  new ApiError('PRECONDITION_REQUIRED', msg)
export const rateLimited = (msg = 'Too many requests', details?: unknown) =>
  new ApiError('RATE_LIMITED', msg, details)

/** Map a failed core call to the Panel error shape (completion spec §5.2). */
export function mapCoreFailure(err: unknown, fallback = 'Core request failed'): ApiError {
  if (err instanceof ApiError) return err

  const status = typeof err === 'object' && err && 'status' in err ? Number((err as { status: number }).status) : NaN
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code ?? '') : ''
  const details = typeof err === 'object' && err && 'details' in err ? (err as { details?: unknown }).details : undefined
  const message = err instanceof Error ? err.message : fallback

  if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError' || /aborted|timeout/i.test(err.message))) {
    return coreUnavailable(message)
  }
  if (status === 401 || status === 403) return coreAuth(message)
  if (status === 404) return notFound(message)
  if (status === 409) return conflict(message, details ?? { code })
  if (status === 422) return validation(message, details)
  if (status >= 500 || Number.isNaN(status)) return coreUnavailable(message)
  return coreUnavailable(message)
}
