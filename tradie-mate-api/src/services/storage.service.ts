import { createHash } from 'node:crypto'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { env } from '../config/env'
import { AppError } from '../utils/errors'
import { getR2Client, R2_BUCKET } from '../config/r2'

function parseBase64Image(dataUrl: string): { buffer: Buffer; contentType: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/)
  if (match) {
    return {
      contentType: match[1],
      buffer: Buffer.from(match[2], 'base64'),
    }
  }
  return {
    contentType: 'image/png',
    buffer: Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64'),
  }
}

export class StorageService {
  static isConfigured(): boolean {
    return getR2Client() !== null
  }

  /**
   * Upload customer signature to private R2 and return the canonical object key (ADR-0054).
   */
  static async uploadSignature(tradieId: string, invoiceId: string, signatureData: string): Promise<string> {
    if (!signatureData || signatureData.length < 100) {
      throw new AppError('Invalid signature data.', 400, 'INVALID_SIGNATURE')
    }

    const { buffer, contentType } = parseBase64Image(signatureData)
    const digest = createHash('sha256').update(buffer).digest('hex')
    const key = `signatures/${tradieId}/${invoiceId}/${digest}.png`
    const client = getR2Client()

    if (!client) {
      if (env.NODE_ENV === 'production') {
        throw new AppError('Signature storage is not configured.', 503, 'STORAGE_UNAVAILABLE')
      }
      return key
    }

    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    )

    return key
  }
}
