import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { tradeDocuments } from '../../db/schema/documents'
import { redisConnection } from '../../config/redis'
import {
  uploadToS3,
  getPresignedUploadUrl,
  headObjectSize,
  getObjectBuffer,
} from '../../services/s3.service'
import { normalizeR2Key } from '../../config/r2'
import { AppError } from '../../utils/errors'
import path from 'path'
import crypto from 'crypto'
import { Queue } from 'bullmq'
import { eq } from 'drizzle-orm'

const VALID_DOC_TYPES = [
  'TRADE_LICENCE',
  'PUBLIC_LIABILITY_INSURANCE',
  'WHITE_CARD',
  'POLICE_CHECK',
  'WORKERS_COMPENSATION',
  'OTHER',
] as const

type DocType = typeof VALID_DOC_TYPES[number]

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024

function sanitizeDocumentRow(doc: typeof tradeDocuments.$inferSelect) {
  const hasFile = Boolean(doc.storagePath || normalizeR2Key(doc.storageUrl))
  return {
    id: doc.id,
    tradieId: doc.tradieId,
    docType: doc.docType,
    status: doc.status,
    issuingAuthority: doc.issuingAuthority,
    docNumber: doc.docNumber,
    issuedAt: doc.issuedAt,
    expiresAt: doc.expiresAt,
    mimeType: doc.mimeType,
    fileSizeBytes: doc.fileSizeBytes,
    verifiedAt: doc.verifiedAt,
    rejectionReason: doc.rejectionReason,
    hasFile,
    filePath: hasFile ? `/api/v1/documents/${doc.id}/file` : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export async function documentRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  /**
   * POST /api/v1/documents/upload
   * Direct multipart upload: App -> API -> Private R2 (ADR-0054).
   */
  fastify.post('/upload', async (request: FastifyRequest, reply) => {
    const tradieId = request.tradie.id

    const data = await request.file({ limits: { fileSize: MAX_FILE_SIZE_BYTES } })
    if (!data) {
      throw new AppError('No file uploaded.', 400, 'MISSING_FILE')
    }

    const documentType = (data.fields?.documentType as any)?.value as DocType
    if (!documentType || !VALID_DOC_TYPES.includes(documentType)) {
      throw new AppError(
        `documentType must be one of: ${VALID_DOC_TYPES.join(', ')}`,
        400,
        'INVALID_DOCUMENT_TYPE',
      )
    }

    if (!ALLOWED_MIMES.has(data.mimetype)) {
      throw new AppError('File must be JPEG, PNG, WEBP, or PDF.', 415, 'UNSUPPORTED_MEDIA_TYPE')
    }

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

    try {
      await uploadToS3(storagePath, fileBuffer, data.mimetype)
    } catch (storageErr) {
      if (storageErr instanceof AppError) throw storageErr
      fastify.log.error({ storageErr, storagePath }, 'R2 Storage upload failed')
      throw new AppError('File storage failed. Please try again.', 502, 'STORAGE_ERROR')
    }

    const [doc] = await db
      .insert(tradeDocuments)
      .values({
        tradieId,
        docType: documentType,
        status: 'PENDING',
        storageUrl: null,
        storagePath,
        mimeType: data.mimetype,
        fileSizeBytes,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    try {
      const ocrQueue = new Queue('document-ocr', { connection: redisConnection })
      await ocrQueue.add(
        'verify',
        { documentId: doc.id, tradieId, storagePath, documentType },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
      )
    } catch (queueErr) {
      fastify.log.warn({ queueErr, docId: doc.id }, 'OCR queue not available — document will remain PENDING')
    }

    return reply.status(202).send({
      success: true,
      data: {
        documentId: doc.id,
        status: doc.status,
        filePath: `/api/v1/documents/${doc.id}/file`,
      },
    })
  })

  /**
   * POST /api/v1/documents/presign
   * Step 1 of direct-to-R2 upload: returns a short-lived presigned PUT URL (300s)
   * targeting the private R2 bucket.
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

    if (!mimeType || !ALLOWED_MIMES.has(mimeType)) {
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
      if (err instanceof AppError) throw err
      fastify.log.error({ err, storagePath }, 'R2 presign failed')
      throw new AppError('Could not create upload URL. Please try again.', 502, 'STORAGE_ERROR')
    }

    const [doc] = await db
      .insert(tradeDocuments)
      .values({
        tradieId,
        docType: documentType,
        status: 'PENDING',
        storageUrl: null,
        storagePath,
        mimeType,
        fileSizeBytes: typeof fileSize === 'number' ? fileSize : 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    return reply.status(201).send({
      success: true,
      data: { documentId: doc.id, uploadUrl, expiresIn: 300 },
    })
  })

  /**
   * POST /api/v1/documents/:id/complete
   * Step 3: confirms the object exists in private R2, updates size, queues OCR.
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

    try {
      const ocrQueue = new Queue('document-ocr', { connection: redisConnection })
      await ocrQueue.add(
        'verify',
        { documentId: doc.id, tradieId, storagePath: doc.storagePath, documentType: doc.docType },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
      )
    } catch (queueErr) {
      fastify.log.warn({ queueErr, docId: doc.id }, 'OCR queue not available — document will remain PENDING')
    }

    return reply.status(200).send({
      success: true,
      data: {
        documentId: doc.id,
        status: doc.status,
        filePath: `/api/v1/documents/${doc.id}/file`,
      },
    })
  })

  /**
   * GET /api/v1/documents/:id/file
   * Tier 1 Auth-Gated Proxy (ADR-0054): streams private document bytes only to the owner.
   * Never issues a public or presigned GET URL.
   */
  fastify.get('/:id/file', async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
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

    const key = normalizeR2Key(doc.storagePath) ?? normalizeR2Key(doc.storageUrl)
    if (!key) {
      throw new AppError('Document file is not available.', 404, 'FILE_NOT_FOUND')
    }

    const object = await getObjectBuffer(key)
    const mime =
      doc.mimeType && ALLOWED_MIMES.has(doc.mimeType)
        ? doc.mimeType
        : ALLOWED_MIMES.has(object.contentType)
          ? object.contentType
          : 'application/octet-stream'
    const ext = mimeToExt(mime)
    const safeFilename = `${doc.docType.toLowerCase()}${ext}`

    request.log.info(
      { event: 'document_file_accessed', documentId: doc.id, tradieId, requestId: request.id },
      'Private document streamed to owner',
    )

    return reply
      .header('Content-Type', mime)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `inline; filename="${safeFilename}"`)
      .send(object.buffer)
  })

  /**
   * GET /api/v1/documents
   * List document metadata for the authenticated tradie (raw R2 URLs/paths & OCR payloads redacted).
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
      data: { documents: docs.map(sanitizeDocumentRow) },
    }
  })
}

function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  }
  return map[mime] ?? ''
}
