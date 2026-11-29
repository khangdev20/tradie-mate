import { S3Client } from '@aws-sdk/client-s3'

// Cloudflare R2 is S3-compatible. We reuse the AWS S3 SDK and point it at R2.
// Region MUST be 'auto' for R2; the endpoint carries the account.
const ENDPOINT =
  process.env.R2_ENDPOINT ||
  (process.env.R2_ACCOUNT_ID
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : undefined)

export const R2_BUCKET = process.env.R2_BUCKET || 'tradiemate-docs'

// Public base for building object URLs (custom domain or <bucket>.<id>.r2.dev).
// No trailing slash.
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

// Build the public URL for a stored object key.
export function r2PublicUrl(key: string): string {
  if (R2_PUBLIC_URL) return `${R2_PUBLIC_URL}/${key}`
  // Fallback: the S3 API endpoint path form (not publicly servable without a
  // public bucket/custom domain — set R2_PUBLIC_URL in production).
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
