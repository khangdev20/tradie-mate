import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * HMAC ký/kiểm webhook giữa core worker và business worker (ADR-0006).
 * Internal API chỉ nhận request có chữ ký hợp lệ.
 */

const SIGNATURE_PREFIX = 'sha256='

export function signPayload(rawBody: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')
  return SIGNATURE_PREFIX + digest
}

export function verifySignature(
  rawBody: string,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature) return false
  const expected = signPayload(rawBody, secret)
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
