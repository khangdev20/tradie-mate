/**
 * Same error shape as core: { error, code, details? } (ADR-0009 / spec).
 */

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN_ROLE'
  | 'FORBIDDEN_ORIGIN'
  | 'PROFILE_CHANGED'
  | 'PLAN_REQUIRED'
  | 'TEMPLATE_REQUIRED'
  | 'CORE_UNREACHABLE'
  | 'VALIDATION'
  | 'NOT_FOUND'

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN_ROLE: 403,
  FORBIDDEN_ORIGIN: 403,
  PROFILE_CHANGED: 409,
  PLAN_REQUIRED: 403,
  TEMPLATE_REQUIRED: 403,
  CORE_UNREACHABLE: 503,
  VALIDATION: 422,
  NOT_FOUND: 404,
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
export const validation = (msg: string, details?: unknown) => new ApiError('VALIDATION', msg, details)
export const notFound = (msg = 'Not found') => new ApiError('NOT_FOUND', msg)
