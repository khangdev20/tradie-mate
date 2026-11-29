import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { tradeDocuments } from '../../db/schema/documents'
import { redisConnection } from '../../config/redis'
import { env } from '../../config/env'
import { uploadToS3, getPresignedUploadUrl, headObjectSize } from '../../services/s3.service'
import { r2PublicUrl } from '../../config/r2'
import { AppError } from '../../utils/errors'
import path from 'path'
import crypto from 'crypto'
import { Queue } from 'bullmq'
import { eq } from 'drizzle-orm'

// Allowed document types matching the enum
const VALID_DOC_TYPES = [
  'TRADE_LICENCE',
  'PUBLIC_LIABILITY_INSURANCE',
  'WHITE_CARD',
  'POLICE_CHECK',
  'WORKERS_COMPENSATION',
  'OTHER',
] as const

type DocType = typeof VALID_DOC_TYPES[number]

// Max file size: 20 MB
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024

export async function documentRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  /**
   * POST /api/v1/documents/upload  (LEGACY / fallback)
   * Legacy upload path: App -> API -> R2. Kept for backward compatibility.
   * The recommended flow uses presign + :id/complete to upload directly to R2.
   *
   * Content-Type: multipart/form-data
   * Fields: file (binary), documentType (one of VALID_DOC_TYPES)
   */
  fastify.post('/upload', async (request: FastifyRequest, reply) => {
    const tradieId = request.tradie.id

    // Parse multipart form
    const data = await request.file()
    if (!data) {
      throw new AppError('No file uploaded.', 400, 'MISSING_FILE')
    }

    // Validate documentType field
    const documentType = (data.fields?.documentType as any)?.value as DocType
    if (!documentType || !VALID_DOC_TYPES.includes(documentType)) {
      throw new AppError(
        `documentType must be one of: ${VALID_DOC_TYPES.join(', ')}`,
        400,
        'INVALID_DOCUMENT_TYPE'
      )
    }

    // Check MIME type
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (!allowedMimes.includes(data.mimetype)) {
      throw new AppError(
        'File must be JPEG, PNG, WEBP, or PDF.',
        415,
        'UNSUPPORTED_MEDIA_TYPE'
      )
    }

    // Read file buffer with size cap
    const chunks: Buffer[] = []
    let totalSize = 0
    for await (const chunk of data.file) {
      totalSize += chunk.length
      if (totalSize > MAX_FILE_SIZE_BYTES) {
        throw new AppError('File exceeds maximum allowed size of 20 MB.', 413, 'FILE_TOO_LARGE')
      }
      chunks.push(chunk as Buffer)
    }
    const fileBuffer = Buffer.concat(chunks)
    const fileSizeBytes = fileBuffer.length

    const ext = path.extname(data.filename || '').toLowerCase() || mimeToExt(data.mimetype)
    const storagePath = `documents/${tradieId}/${documentType}/${crypto.randomUUID()}${ext}`

    let storageUrl = ''

    // Upload to Cloudflare R2 (S3-compatible) object storage
    try {
      storageUrl = await uploadToS3(storagePath, fileBuffer, data.mimetype)
    } catch (storageErr) {
      fastify.log.error({ storageErr, storagePath }, 'R2 Storage upload failed')
      throw new AppError('File storage failed. Please try again.', 502, 'STORAGE_ERROR')
    }

    // Create DB record with PENDING status
    const [doc] = await db
      .insert(tradeDocuments)
      .values({
        tradieId,
        docType: documentType,
        status: 'PENDING',
        storageUrl,
        storagePath,
        mimeType: data.mimetype,
        fileSizeBytes,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    // Queue async OCR/verification (best-effort)
    try {
      const ocrQueue = new Queue('document-ocr', { connection: redisConnection })
      await ocrQueue.add('verify', { documentId: doc.id, tradieId, storageUrl, documentType }, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      })
    } catch (queueErr) {
      fastify.log.warn({ queueErr, docId: doc.id }, 'OCR queue not available — document will remain PENDING')
    }

    return reply.status(202).send({
      success: true,
      data: {
        documentId: doc.id,
        status: doc.status,
        fileUrl: storageUrl,
      },
    })
  })

  /**
   * POST /api/v1/documents/presign
   * Step 1 of the presigned URL flow: return a URL for the client to PUT the file directly to R2.
   * Create the database record in PENDING status.
   *
   * Body JSON: { documentType, mimeType, fileSize? }
   * Returns: { documentId, uploadUrl, storagePath, expiresIn }
   */
  fastify.post('/presign', async (request: FastifyRequest, reply) => {
    const tradieId = request.tradie.id
    const { documentType, mimeType, fileSize } = (request.body ?? {}) as {
      documentType?: DocType
      mimeType?: string
      fileSize?: number
    }

    if (!documentType || !VALID_DOC_TYPES.includes(documentType)) {
      throw new AppError(
        `documentType must be one of: ${VALID_DOC_TYPES.join(', ')}`,
        400,
        'INVALID_DOCUMENT_TYPE',
      )
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (!mimeType || !allowedMimes.includes(mimeType)) {
      throw new AppError('File must be JPEG, PNG, WEBP, or PDF.', 415, 'UNSUPPORTED_MEDIA_TYPE')
    }

    if (typeof fileSize === 'number' && fileSize > MAX_FILE_SIZE_BYTES) {
      throw new AppError('File exceeds maximum allowed size of 20 MB.', 413, 'FILE_TOO_LARGE')
    }

    const ext = mimeToExt(mimeType)
    const storagePath = `documents/${tradieId}/${documentType}/${crypto.randomUUID()}${ext}`

    let uploadUrl: string
    try {
      uploadUrl = await getPresignedUploadUrl(storagePath, mimeType, 300)
    } catch (err) {
      fastify.log.error({ err, storagePath }, 'R2 presign failed')
      throw new AppError('Could not create upload URL. Please try again.', 502, 'STORAGE_ERROR')
    }

    const [doc] = await db
      .insert(tradeDocuments)
      .values({
        tradieId,
        docType: documentType,
        status: 'PENDING',
        storageUrl: r2PublicUrl(storagePath),
        storagePath,
        mimeType,
        fileSizeBytes: typeof fileSize === 'number' ? fileSize : 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    return reply.status(201).send({
      success: true,
      data: { documentId: doc.id, uploadUrl, storagePath, expiresIn: 300 },
    })
  })

  /**
   * POST /api/v1/documents/:id/complete
   * Step 3: the client calls this after the PUT to R2. The API confirms the file exists,
   * updates its size, and queues OCR.
   */
  fastify.post('/:id/complete', async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
    const tradieId = request.tradie.id
    const { id } = request.params

    const [doc] = await db
      .select()
      .from(tradeDocuments)
      .where(eq(tradeDocuments.id, id))
      .limit(1)

    if (!doc || doc.tradieId !== tradieId) {
      throw new AppError('Document not found.', 404, 'NOT_FOUND')
    }
    if (!doc.storagePath) {
      throw new AppError('Document has no storage path.', 409, 'NO_STORAGE_PATH')
    }

    // Verify the file was uploaded to R2.
    const size = await headObjectSize(doc.storagePath)
    if (size === null) {
      throw new AppError('Upload not found on storage. Please upload the file first.', 409, 'UPLOAD_NOT_FOUND')
    }
    if (size > MAX_FILE_SIZE_BYTES) {
      throw new AppError('File exceeds maximum allowed size of 20 MB.', 413, 'FILE_TOO_LARGE')
    }

    await db
      .update(tradeDocuments)
      .set({ fileSizeBytes: size, updatedAt: new Date() })
      .where(eq(tradeDocuments.id, doc.id))

    // Queue OCR on a best-effort basis.
    try {
      const ocrQueue = new Queue('document-ocr', { connection: redisConnection })
      await ocrQueue.add(
        'verify',
        { documentId: doc.id, tradieId, storageUrl: doc.storageUrl, documentType: doc.docType },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
      )
    } catch (queueErr) {
      fastify.log.warn({ queueErr, docId: doc.id }, 'OCR queue not available — document will remain PENDING')
    }

    return reply.status(200).send({
      success: true,
      data: { documentId: doc.id, status: doc.status, fileUrl: doc.storageUrl },
    })
  })

  /**
   * GET /api/v1/documents
   * List all documents for the authenticated tradie.
   */
  fastify.get('/', async (request) => {
    const tradieId = request.tradie.id

    const docs = await db
      .select()
      .from(tradeDocuments)
      .where(eq(tradeDocuments.tradieId, tradieId))
      .orderBy(tradeDocuments.createdAt)

    return {
      success: true,
      data: { documents: docs },
    }
  })
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  }
  return map[mime] ?? ''
}
