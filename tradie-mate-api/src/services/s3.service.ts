import { PutObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { getR2Client, R2_BUCKET, normalizeR2Key } from '../config/r2'
import { env } from '../config/env'
import { AppError } from '../utils/errors'

// Private object storage on Cloudflare R2 (S3-compatible API — ADR-0054).
// Function names kept for backwards compatibility with existing callers.

export interface SignedUrlOptions {
  responseContentType?: string
  responseContentDisposition?: string
}

export interface StoredObjectBuffer {
  buffer: Buffer
  contentType: string
  contentLength: number
}

export async function uploadToS3(key: string, body: Buffer, contentType: string): Promise<string> {
  const client = getR2Client()
  if (!client) {
    if (env.NODE_ENV === 'production') {
      throw new AppError('File storage is not configured.', 503, 'STORAGE_UNAVAILABLE')
    }
    return key
  }

  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  )

  return key
}

/**
 * Create a short-lived presigned GET URL for Tier 2 objects (e.g. 60s Invoice PDF).
 * Fails closed when R2 is not configured so no broken/public URL is ever returned.
 */
export async function getSignedS3Url(
  key: string,
  expiresIn = 60,
  options?: SignedUrlOptions,
): Promise<string> {
  const safeKey = normalizeR2Key(key)
  if (!safeKey) {
    throw new AppError('Invalid storage object key.', 400, 'INVALID_STORAGE_KEY')
  }
  const client = getR2Client()
  if (!client) {
    throw new AppError('File storage is not configured.', 503, 'STORAGE_UNAVAILABLE')
  }

  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: safeKey,
      ResponseContentType: options?.responseContentType,
      ResponseContentDisposition: options?.responseContentDisposition,
    }),
    { expiresIn },
  )
}

/**
 * Create a presigned PUT URL for the client to upload directly to private R2.
 * contentType must match the Content-Type header sent with the client's PUT.
 */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string,
  expiresIn = 300,
): Promise<string> {
  const client = getR2Client()
  if (!client) {
    throw new AppError('File storage is not configured.', 503, 'STORAGE_UNAVAILABLE')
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

/**
 * Fetch a private object from R2 for authenticated Tier 1 API streaming.
 */
export async function getObjectBuffer(keyOrUrl: string): Promise<StoredObjectBuffer> {
  const key = normalizeR2Key(keyOrUrl)
  if (!key) {
    throw new AppError('File not found.', 404, 'FILE_NOT_FOUND')
  }
  const client = getR2Client()
  if (!client) {
    throw new AppError('File storage is not configured.', 503, 'STORAGE_UNAVAILABLE')
  }

  try {
    const res = await client.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }))
    const bytes = await res.Body?.transformToByteArray()
    if (!bytes) {
      throw new AppError('File not found.', 404, 'FILE_NOT_FOUND')
    }
    const buffer = Buffer.from(bytes)
    return {
      buffer,
      contentType: res.ContentType || 'application/octet-stream',
      contentLength: res.ContentLength ?? buffer.length,
    }
  } catch (err: any) {
    if (err instanceof AppError) throw err
    if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
      throw new AppError('File not found.', 404, 'FILE_NOT_FOUND')
    }
    throw err
  }
}

export async function downloadFromS3Url(storageUrlOrKey: string): Promise<Buffer> {
  const { buffer } = await getObjectBuffer(storageUrlOrKey)
  return buffer
}
