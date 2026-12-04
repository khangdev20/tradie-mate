/**
 * Shared Zod contracts for Core public + partner HTTP surfaces (ADR-0044).
 * Source of truth for OpenAPI 3.1 export and request validation.
 */
import { z } from 'zod'

const uuid = z.string().uuid()

/** Nested error shape for partner routes and newly standardised Core responses. */
export const coreErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
})
export type CoreErrorBody = z.infer<typeof coreErrorBodySchema>

/** Temporary dual-envelope: legacy mobile routes may still wrap with success. */
export const legacySuccessEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data })

export const dataEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    data,
    meta: z.record(z.unknown()).optional(),
  })

/** Opaque (created_at, id) cursor for public Core list routes — distinct from internal UUID cursors. */
export const listCursorQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const listCursorMetaSchema = z.object({
  nextCursor: z.string().nullable(),
  limit: z.number().int(),
})

export const invoiceLineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.number().positive().finite(),
  unitPriceCents: z.number().int().nonnegative(),
  unit: z.string().trim().min(1).max(32).optional(),
  discountCents: z.number().int().nonnegative().optional(),
  discountPercent: z.number().min(0).max(100).optional(),
}).superRefine((item, ctx) => {
  if (item.discountCents !== undefined && item.discountPercent !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Cannot combine discountCents and discountPercent',
      path: ['discountCents'],
    })
  }
})

export const invoiceCreateBodySchema = z.object({
  jobId: uuid,
  customerId: uuid.optional(),
  items: z.array(invoiceLineItemSchema).min(1),
})
export type InvoiceCreateBody = z.infer<typeof invoiceCreateBodySchema>

export const jobStatusSchema = z.enum([
  'DRAFT', 'UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED', 'CANCELLED',
])

export const jobCreateBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  customerName: z.string().trim().min(1).max(200).optional(),
  customerPhone: z.string().trim().min(5).max(20).optional(),
  customerId: uuid.optional(),
  description: z.string().max(5000).optional(),
  jobType: z.string().max(100).optional(),
  scheduledAt: z.string().datetime().optional(),
  estimatedDurationMin: z.number().int().positive().max(24 * 60).optional(),
  urgency: z.enum(['EMERGENCY', 'TODAY', 'THIS_WEEK', 'FLEXIBLE']).optional(),
  source: z.enum(['MANUAL', 'PHONE_CALL', 'CUSTOMER_BOOKING', 'REFERRAL', 'WEBSITE']).optional(),
  notes: z.string().max(5000).optional(),
})

export const jobTransitionBodySchema = z.object({
  status: jobStatusSchema,
  expectedVersion: z.number().int().positive().optional(),
})

export const customerCreateBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(1).max(20),
  email: z.string().trim().email().max(255).nullish(),
  address: z.string().trim().max(500).nullish(),
  suburb: z.string().trim().max(100).nullish(),
  state: z.string().trim().max(3).nullish(),
  postcode: z.string().trim().max(4).nullish(),
  notes: z.string().max(5000).nullish(),
})

export const partnerLeadBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(5).max(20),
  email: z.string().trim().email().max(255).optional(),
  address: z.string().trim().min(1).max(500).optional(),
  message: z.string().trim().min(1).max(4000).optional(),
  source: z.string().trim().max(50).optional(),
})

export const partnerScopesSchema = z.enum([
  'leads:write',
  'jobs:read',
  'invoices:read',
])
export type PartnerScope = z.infer<typeof partnerScopesSchema>

export const PARTNER_EVENT_TYPES = [
  'job.created',
  'job.completed',
  'invoice.paid',
] as const
export type PartnerEventType = (typeof PARTNER_EVENT_TYPES)[number]

export const partnerWebhookPayloadSchema = z.object({
  id: uuid,
  type: z.enum(PARTNER_EVENT_TYPES),
  orgId: uuid,
  occurredAt: z.string().datetime(),
  data: z.record(z.unknown()),
})

// —— Expenses + mobile tax report (ADR-0047 Slice 2) ——

const dayYmd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

/** Client sends GST-inclusive total + explicit claimable flag; never client gstCents. */
export const expenseCreateBodySchema = z.object({
  supplier: z.string().trim().min(1).max(200),
  spentOn: dayYmd,
  amountCents: z.number().int().positive(),
  /** Explicit labelled toggle on the app — required, no hidden default. */
  gstClaimable: z.boolean(),
  jobId: uuid.nullish(),
}).strict()
export type ExpenseCreateBody = z.infer<typeof expenseCreateBodySchema>

export const expenseSchema = z.object({
  id: uuid,
  supplier: z.string(),
  spentOn: dayYmd,
  amountCents: z.number().int().nonnegative(),
  gstCents: z.number().int().nonnegative(),
  currency: z.string(),
  jobId: uuid.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type Expense = z.infer<typeof expenseSchema>

export const expenseListResponseSchema = z.object({
  expenses: z.array(expenseSchema),
  nextCursor: z.string().nullable(),
})
export type ExpenseListResponse = z.infer<typeof expenseListResponseSchema>

export const expenseCreateResponseSchema = z.object({
  expense: expenseSchema,
})
export type ExpenseCreateResponse = z.infer<typeof expenseCreateResponseSchema>

export const taxReportQuerySchema = z.object({
  period: z.enum(['month', 'quarter', 'year']).default('quarter'),
})
export type TaxReportQuery = z.infer<typeof taxReportQuerySchema>

export const taxReportResponseSchema = z.object({
  period: z.string(),
  from: dayYmd,
  to: dayYmd,
  bas: z.object({
    from: dayYmd,
    to: dayYmd,
    salesInclGstCents: z.number().int(),
    gstCollectedCents: z.number().int(),
    gstOnExpensesCents: z.number().int(),
    basGstToPayCents: z.number().int(),
  }).nullable(),
  exclusions: z.array(z.string()),
  /** True when there are no paid invoices and no (non-deleted) expenses in scope. */
  empty: z.boolean(),
})
export type TaxReportResponse = z.infer<typeof taxReportResponseSchema>
