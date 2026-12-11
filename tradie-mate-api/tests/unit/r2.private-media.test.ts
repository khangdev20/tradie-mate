import { beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'

describe('ADR-0054: Private R2 media storage & short-lived invoice PDF', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  describe('normalizeR2Key', () => {
    it('accepts canonical keys, strips legacy R2 URLs, and rejects file:// or traversal', async () => {
      const r2: any = await import('../../src/config/r2')
      expect(typeof r2.normalizeR2Key).toBe('function')

      expect(r2.normalizeR2Key('documents/t1/TRADE_LICENCE/abc.pdf')).toBe('documents/t1/TRADE_LICENCE/abc.pdf')
      expect(r2.normalizeR2Key('invoices/t1/inv-1.pdf')).toBe('invoices/t1/inv-1.pdf')
      expect(r2.normalizeR2Key('signatures/t1/inv-1/deadbeef.png')).toBe('signatures/t1/inv-1/deadbeef.png')

      // Legacy full R2 URLs (endpoint form & custom domain form)
      expect(
        r2.normalizeR2Key('https://acct.r2.cloudflarestorage.com/tradiemate-docs/invoices/t1/inv-1.pdf'),
      ).toBe('invoices/t1/inv-1.pdf')
      expect(r2.normalizeR2Key('https://cdn.example.com/documents/t1/a.jpg')).toBe('documents/t1/a.jpg')

      // Invalid / broken / traversal paths rejected
      expect(r2.normalizeR2Key('file:///docs/invoices/inv-2.pdf')).toBeNull()
      expect(r2.normalizeR2Key('/docs/invoices/inv-2.pdf')).toBeNull()
      expect(r2.normalizeR2Key('/tradiemate-docs/invoices/t1/inv-1.pdf')).toBeNull()
      expect(r2.normalizeR2Key('documents/../secrets.txt')).toBeNull()
      expect(r2.normalizeR2Key('')).toBeNull()
      expect(r2.normalizeR2Key(null)).toBeNull()
      expect(r2.normalizeR2Key(undefined)).toBeNull()
    })
  })

  describe('Tier 1 — Documents redaction & auth-gated file streaming', () => {
    it('redacts storageUrl, storagePath, and ocrPayload in GET /documents and streams owned file with no-store headers', async () => {
      const ownedDoc = {
        id: '11111111-1111-4111-8111-111111111111',
        tradieId: 'tradie-1',
        docType: 'POLICE_CHECK',
        status: 'VERIFIED',
        issuingAuthority: 'AFP',
        docNumber: 'PC-123',
        issuedAt: null,
        expiresAt: new Date('2027-06-01T00:00:00.000Z'),
        storageUrl: 'https://pub.r2.dev/documents/tradie-1/POLICE_CHECK/secret.pdf',
        storagePath: 'documents/tradie-1/POLICE_CHECK/secret.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1234,
        verifiedAt: new Date('2026-06-01T00:00:00.000Z'),
        rejectionReason: null,
        ocrPayload: '{"rawText":"sensitive"}',
        createdAt: new Date('2026-06-01T00:00:00.000Z'),
        updatedAt: new Date('2026-06-01T00:00:00.000Z'),
      }

      let currentQueryResult: any[] = [ownedDoc]
      const selectChain: any = {
        from: vi.fn(() => selectChain),
        where: vi.fn(() => selectChain),
        orderBy: vi.fn(() => Promise.resolve(currentQueryResult)),
        limit: vi.fn(() => Promise.resolve(currentQueryResult)),
      }

      const getObjectBufferMock = vi.fn().mockResolvedValue({
        buffer: Buffer.from('%PDF-1.4 fake'),
        contentType: 'application/pdf',
        contentLength: 13,
      })

      vi.doMock('../../src/middleware/auth.middleware', () => ({
        requireAuth: async (req: any) => {
          req.tradie = { id: 'tradie-1' }
        },
      }))
      vi.doMock('../../src/config/db', () => ({
        db: { select: vi.fn(() => selectChain) },
      }))
      vi.doMock('../../src/config/redis', () => ({ redisConnection: {} }))
      vi.doMock('../../src/config/env', () => ({ env: { NODE_ENV: 'test' } }))
      vi.doMock('../../src/services/s3.service', () => ({
        uploadToS3: vi.fn(),
        getPresignedUploadUrl: vi.fn(),
        headObjectSize: vi.fn(),
        getObjectBuffer: getObjectBufferMock,
      }))

      const { documentRoutes } = await import('../../src/routes/documents/index')
      const app = Fastify()
      app.register(documentRoutes, { prefix: '/api/v1/documents' })
      await app.ready()

      // 1. GET /documents redacts sensitive storage & OCR fields
      const listRes = await app.inject({ method: 'GET', url: '/api/v1/documents' })
      expect(listRes.statusCode).toBe(200)
      const listBody = listRes.json()
      const doc = listBody.data.documents[0]
      expect(doc.id).toBe(ownedDoc.id)
      expect(doc.hasFile).toBe(true)
      expect(doc.storageUrl).toBeUndefined()
      expect(doc.storagePath).toBeUndefined()
      expect(doc.ocrPayload).toBeUndefined()

      // 2. GET /documents/:id/file streams private R2 bytes with strict headers
      const fileRes = await app.inject({
        method: 'GET',
        url: `/api/v1/documents/${ownedDoc.id}/file`,
      })
      expect(fileRes.statusCode).toBe(200)
      expect(fileRes.headers['cache-control']).toBe('private, no-store')
      expect(fileRes.headers['x-content-type-options']).toBe('nosniff')
      expect(fileRes.headers['content-type']).toContain('application/pdf')
      expect(fileRes.rawPayload.toString()).toBe('%PDF-1.4 fake')
      expect(getObjectBufferMock).toHaveBeenCalledWith('documents/tradie-1/POLICE_CHECK/secret.pdf')

      // 3. Another tradie's doc returns 404
      currentQueryResult = [{ ...ownedDoc, tradieId: 'other-tradie' }]
      const forbiddenRes = await app.inject({
        method: 'GET',
        url: `/api/v1/documents/${ownedDoc.id}/file`,
      })
      expect(forbiddenRes.statusCode).toBe(404)

      await app.close()
    })
  })

  describe('Tier 2 — Short-lived (60s) Invoice PDF & Tier 1 Signature stream', () => {
    it('regenerates broken file:// pdfUrl (INV-0002), stores canonical key, and returns 60s signed URL with no-store', async () => {
      const brokenInvoice = {
        id: '22222222-2222-4222-8222-222222222222',
        orgId: 'org-1',
        tradieId: 'tradie-1',
        invoiceNumber: 'INV-0002',
        status: 'OVERDUE',
        subtotalCents: 30900,
        gstCents: 3090,
        totalCents: 33990,
        dueAt: new Date('2026-11-23T00:00:00.000Z'),
        pdfUrl: 'file:///docs/invoices/22222222-2222-4222-8222-222222222222.pdf',
        signatureUrl: 'signatures/tradie-1/22222222-2222-4222-8222-222222222222/abc.png',
        signatureData: null,
      }

      let selectCall = 0
      const makeSelect = () => {
        const idx = selectCall++
        const chain: any = {
          from: vi.fn(() => chain),
          where: vi.fn(() => {
            if (idx === 2) return Promise.resolve([]) // invoiceItems
            return chain
          }),
          limit: vi.fn(() => {
            if (idx === 0) return Promise.resolve([brokenInvoice]) // invoice lookup
            if (idx === 1) return Promise.resolve([{ firstName: 'Mia', lastName: 'Carter', abn: '51824753556' }])
            return Promise.resolve([brokenInvoice]) // signature lookup
          }),
        }
        return chain
      }

      const updateSetSpy = vi.fn(() => ({ where: vi.fn().mockResolvedValue([]) }))
      const generatePdfMock = vi.fn().mockResolvedValue({
        storagePath: 'invoices/tradie-1/22222222-2222-4222-8222-222222222222.pdf',
        pdfUrl: 'invoices/tradie-1/22222222-2222-4222-8222-222222222222.pdf',
      })
      const getSignedS3UrlMock = vi
        .fn()
        .mockResolvedValue('https://acct.r2.cloudflarestorage.com/tradiemate-docs/invoices/tradie-1/inv-2.pdf?X-Amz-Expires=60')
      const getObjectBufferMock = vi.fn().mockResolvedValue({
        buffer: Buffer.from('PNGDATA'),
        contentType: 'image/png',
        contentLength: 7,
      })

      vi.doMock('../../src/middleware/auth.middleware', () => ({
        requireAuth: async (req: any) => {
          req.tradie = { id: 'tradie-1' }
          req.tenant = { orgId: 'org-1', accountId: 'tradie-1', profileId: 'p1', role: 'owner' }
        },
        requireOnboarded: async () => {},
      }))
      vi.doMock('../../src/utils/tenant', () => ({
        requireTenant: () => ({ orgId: 'org-1', accountId: 'tradie-1', profileId: 'p1', role: 'owner' }),
      }))
      vi.doMock('../../src/config/db', () => ({
        db: {
          select: vi.fn(() => makeSelect()),
          update: vi.fn(() => ({ set: updateSetSpy })),
        },
      }))
      vi.doMock('../../src/services/pdf.service', () => ({
        generateInvoicePdf: generatePdfMock,
      }))
      vi.doMock('../../src/services/s3.service', () => ({
        getSignedS3Url: getSignedS3UrlMock,
        getObjectBuffer: getObjectBufferMock,
      }))
      vi.doMock('../../src/services/invoice-write.service', () => ({
        createInvoice: vi.fn(),
        requireInvoiceKey: vi.fn(),
        saveInvoiceSignature: vi.fn(),
      }))
      vi.doMock('../../src/services/payment.service', () => ({
        PaymentService: { markInvoicePaid: vi.fn() },
        requireManualMethod: vi.fn(),
      }))

      const { invoiceRoutes } = await import('../../src/routes/invoices/index')
      const app = Fastify()
      app.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
      await app.ready()

      // 1. GET /invoices/:id/pdf regenerates legacy file:// URL and signs for 60s
      const pdfRes = await app.inject({
        method: 'GET',
        url: `/api/v1/invoices/${brokenInvoice.id}/pdf`,
      })
      expect(pdfRes.statusCode).toBe(200)
      expect(pdfRes.headers['cache-control']).toBe('private, no-store')
      expect(generatePdfMock).toHaveBeenCalledTimes(1)
      expect(updateSetSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          pdfUrl: 'invoices/tradie-1/22222222-2222-4222-8222-222222222222.pdf',
        }),
      )
      expect(getSignedS3UrlMock).toHaveBeenCalledWith(
        'invoices/tradie-1/22222222-2222-4222-8222-222222222222.pdf',
        60,
        expect.objectContaining({
          responseContentType: 'application/pdf',
          responseContentDisposition: expect.stringContaining('INV-0002.pdf'),
        }),
      )
      const pdfBody = pdfRes.json()
      expect(pdfBody.data.expiresIn).toBe(60)
      expect(pdfBody.data.pdfUrl).toContain('https://')

      // 2. GET /invoices/:id/signature/file streams PNG with no-store
      const sigRes = await app.inject({
        method: 'GET',
        url: `/api/v1/invoices/${brokenInvoice.id}/signature/file`,
      })
      expect(sigRes.statusCode).toBe(200)
      expect(sigRes.headers['cache-control']).toBe('private, no-store')
      expect(sigRes.headers['x-content-type-options']).toBe('nosniff')
      expect(sigRes.headers['content-type']).toContain('image/png')
      expect(sigRes.rawPayload.toString()).toBe('PNGDATA')

      await app.close()
    })

    it('fails closed with 503 STORAGE_UNAVAILABLE when R2 is unconfigured', async () => {
      vi.doUnmock('../../src/services/s3.service')
      vi.doMock('../../src/config/r2', () => ({
        getR2Client: () => null,
        R2_BUCKET: 'tradiemate-docs',
        normalizeR2Key: (k: string) => k,
      }))
      vi.doMock('../../src/config/env', () => ({
        env: { NODE_ENV: 'production' },
      }))

      const s3 = await import('../../src/services/s3.service')
      await expect(s3.getSignedS3Url('invoices/t1/inv-1.pdf', 60)).rejects.toMatchObject({
        statusCode: 503,
        code: 'STORAGE_UNAVAILABLE',
      })
      await expect(s3.getObjectBuffer('documents/t1/a.pdf')).rejects.toMatchObject({
        statusCode: 503,
        code: 'STORAGE_UNAVAILABLE',
      })
      await expect(s3.uploadToS3('documents/t1/a.pdf', Buffer.from('x'), 'application/pdf')).rejects.toMatchObject({
        statusCode: 503,
        code: 'STORAGE_UNAVAILABLE',
      })
    })
  })
})
