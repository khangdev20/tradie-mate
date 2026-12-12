import { S3Client } from '@aws-sdk/client-s3'

// Cloudflare R2 is S3-compatible. We reuse the AWS S3 SDK and point it at R2.
// Region MUST be 'auto' for R2; the endpoint carries the account.
const ENDPOINT =
  process.env.R2_ENDPOINT ||
  (process.env.R2_ACCOUNT_ID
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : undefined)

export const R2_BUCKET = process.env.R2_BUCKET || 'tradiemate-docs'

// Deprecated for private objects (ADR-0054): kept only for dedicated public storefront assets.
export const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '')

let client: S3Client | null = null

export function getR2Client(): S3Client | null {
  if (!ENDPOINT || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    return null
  }
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    })
  }
  return client
}

// Build the public URL for explicitly public storefront assets only.
export function r2PublicUrl(key: string): string {
  if (R2_PUBLIC_URL) return `${R2_PUBLIC_URL}/${key}`
  if (ENDPOINT) return `${ENDPOINT}/${R2_BUCKET}/${key}`
  return `/${R2_BUCKET}/${key}`
}

export function r2KeyFromUrl(storageUrl: string): string {
  const url = new URL(storageUrl)
  let path = url.pathname.slice(1) // drop leading '/'
  // Endpoint-form URLs include the bucket as the first segment; strip it.
  if (path.startsWith(`${R2_BUCKET}/`)) {
    path = path.slice(R2_BUCKET.length + 1)
  }
  return path
}

/**
 * Resolve a stored R2 reference (canonical relative key or legacy http(s) R2 URL)
 * into a validated object key. Returns null for empty values, file:// / local paths,
 * or path traversal attempts.
 */
export function normalizeR2Key(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null

  let candidate: string
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      candidate = r2KeyFromUrl(trimmed)
    } catch {
      return null
    }
  } else if (trimmed.includes('://') || trimmed.startsWith('/')) {
    // Reject file://, data:, and legacy relative filesystem paths like /docs/... or /tradiemate-docs/...
    return null
  } else {
    candidate = trimmed
  }

  if (!candidate || candidate.startsWith('/') || candidate.includes('\\')) return null
  const segments = candidate.split('/')
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null
  return candidate
}
