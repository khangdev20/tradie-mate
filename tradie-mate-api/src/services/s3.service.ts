import { PutObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { getR2Client, R2_BUCKET, r2PublicUrl, r2KeyFromUrl } from '../config/r2'

// Object storage on Cloudflare R2 (S3-compatible API).
// Function names kept for backwards compatibility with existing callers.

export async function uploadToS3(key: string, body: Buffer, contentType: string): Promise<string> {
  const client = getR2Client()
  if (!client) {
    return r2PublicUrl(key)
  }

  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  )

  return r2PublicUrl(key)
}

export async function getSignedS3Url(key: string, expiresIn = 3600): Promise<string> {
  const client = getR2Client()
  if (!client) return r2PublicUrl(key)

  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }),
    { expiresIn },
  )
}

/**
 * Create a presigned PUT URL for the client to upload directly to R2, bypassing the API.
 * contentType must match the Content-Type header sent with the client's PUT.
 */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string,
  expiresIn = 300,
): Promise<string> {
  const client = getR2Client()
  if (!client) {
    throw new Error('R2 not configured')
  }
  return getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn },
  )
}

/**
 * Check whether an object exists in R2 after the client's PUT.
 * Return its size in bytes, or null if missing.
 */
export async function headObjectSize(key: string): Promise<number | null> {
  const client = getR2Client()
  if (!client) return null
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }))
    return res.ContentLength ?? 0
  } catch {
    return null
  }
}

export async function downloadFromS3Url(storageUrl: string): Promise<Buffer> {
  const client = getR2Client()
  if (!client) {
    throw new Error('R2 not configured')
  }

  const key = r2KeyFromUrl(storageUrl)

  const res = await client.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }))
  const bytes = await res.Body?.transformToByteArray()
  if (!bytes) throw new Error('Empty R2 object')
  return Buffer.from(bytes)
}
