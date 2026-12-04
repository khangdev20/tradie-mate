/**
 * Zod contracts for core internal API v2 (ADR-0036).
 * Core validates responses; business parses what it receives.
 */
import { z } from 'zod'

const uuid = z.string().uuid()
const isoDateTime = z.string().datetime({ offset: true })
const cursorLimit = z.coerce.number().int().min(1).max(100).default(25)
const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const smsPurposeSchema = z.enum([
  'enquiry_reply',
  'quote_nudge',
  'review_request',
  'payment_reminder',
])
export type SmsPurpose = z.infer<typeof smsPurposeSchema>

export const createJobFromEnquiryBodySchema = z.object({
  enquiryId: uuid,
  customerName: z.string().min(1).max(200),
  customerPhone: z.string().min(5).max(20),
  customerEmail: z.string().email().optional(),
  suburb: z.string().max(100).optional(),
  message: z.string().min(1).max(5000),
  sourceChannel: z.string().max(50).optional(),
  photoKeys: z.array(z.string().min(1).max(512)).max(20).optional(),
})

export const createJobFromEnquiryResponseSchema = z.object({
  jobId: uuid,
  customerId: uuid,
})

export const sendSmsBodySchema = z.object({
  to: z.string().min(5).max(20),
  body: z.string().min(1).max(1600),
  purpose: smsPurposeSchema,
})

export const sendSmsResponseSchema = z.object({
  messageId: z.string().min(1),
})

export const startPaymentBodySchema = z.discriminatedUnion('purpose', [
  z.object({
    purpose: z.literal('invoice'),
    invoiceId: uuid,
  }),
  z.object({
    purpose: z.literal('template'),
    templateId: z.string().min(1).max(120),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
    amountCents: z.number().int().positive().optional(),
  }),
  z.object({
    purpose: z.literal('plan'),
    planCode: z.string().min(1).max(64),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
  }),
])

export const startPaymentResponseSchema = z.object({
  clientSecret: z.string().min(1).optional(),
  url: z.string().url().optional(),
}).refine((v) => Boolean(v.clientSecret || v.url), {
  message: 'Either clientSecret or url is required',
})

export const cursorQuerySchema = z.object({
  cursor: uuid.optional(),
  limit: cursorLimit,
})

export const moneyCentsSchema = z.object({
  amountCents: z.number().int(),
  gstCents: z.number().int().optional(),
  gstIncluded: z.boolean().optional(),
})

export const customerSummarySchema = z.object({
  id: uuid,
  name: z.string(),
  phone: z.string(),
  suburb: z.string().nullable(),
  source: z.string(),
  jobsCount: z.number().int().nonnegative(),
  /** `null` when the caller's role may not see money (managers, ADR-0042 D11). Core always sends a number. */
  spentCents: z.number().int().nonnegative().nullable(),
  lastJobAt: isoDateTime.nullable(),
  /**
   * Unpaid balance of sent and overdue invoices, and the overdue part of it (ADR-0042 B2).
   * `null` for roles that may not see money. Optional: older Core omits them.
   */
  owedCents: z.number().int().nullable().optional(),
  overdueCents: z.number().int().nullable().optional(),
})

export const customerDetailSchema = customerSummarySchema.extend({
  email: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
})

export const paymentsSummarySchema = z.object({
  owedCents: z.number().int(),
  overdueCents: z.number().int(),
  paidThisMonthCents: z.number().int(),
  gstCents: z.number().int(),
  nextPayoutCents: z.number().int().nullable(),
  nextPayoutAt: isoDateTime.nullable(),
  /** Counts behind the totals (ADR-0042 B2). Optional: older Core omits them. */
  invoiceCount: z.number().int().nonnegative().optional(),
  owedCount: z.number().int().nonnegative().optional(),
  overdueCount: z.number().int().nonnegative().optional(),
})

export const invoiceListItemSchema = z.object({
  id: uuid,
  number: z.string(),
  status: z.string(),
  totalCents: z.number().int(),
  gstCents: z.number().int(),
  customerName: z.string().nullable(),
  dueAt: isoDateTime.nullable(),
  paidAt: isoDateTime.nullable(),
  /** Person on the invoice's job (ADR-0042 B1). Optional: older Core omits it. */
  profileId: uuid.nullable().optional(),
  profileName: z.string().nullable().optional(),
})

export const reportsSummarySchema = z.object({
  period: z.string(),
  revenueCents: z.number().int(),
  jobsCount: z.number().int(),
  averageJobCents: z.number().int(),
  repeatRate: z.number().nullable(),
  weeklyRevenueCents: z.array(z.number().int()),
  basGstCollectedCents: z.number().int(),
  basGstOnExpensesCents: z.number().int(),
  exclusions: z.array(z.string()),
  /** First and last day of the selected period, today for a period to date (ADR-0042 B2). Optional: older Core omits them. */
  from: dayString.optional(),
  to: dayString.optional(),
  /** Paid invoice totals including GST for the selected period, and per week. */
  salesInclGstCents: z.number().int().optional(),
  weeklySalesInclGstCents: z.array(z.number().int()).optional(),
  /**
   * The current BAS quarter to date, whatever period is selected; cash basis (paid invoices).
   * `basGstToPayCents` is signed: negative means a refund. `null` when the business is not
   * GST registered. Replaces `basGstCollectedCents` / `basGstOnExpensesCents` in the Panel.
   */
  bas: z.object({
    from: dayString,
    to: dayString,
    salesInclGstCents: z.number().int(),
    gstCollectedCents: z.number().int(),
    gstOnExpensesCents: z.number().int(),
    basGstToPayCents: z.number().int(),
  }).nullable().optional(),
  /**
   * The previous calendar period cut to the same number of elapsed days (ADR-0042 B4): 1 to 5
   * December compares with 1 to 5 November. `null` when that window had no paid invoices and no
   * completed jobs. Optional: older Core omits it.
   */
  previous: z.object({
    from: dayString,
    to: dayString,
    revenueCents: z.number().int(),
    jobsCount: z.number().int(),
    averageJobCents: z.number().int(),
    repeatRate: z.number().nullable(),
  }).nullable().optional(),
  /**
   * Revenue in the selected period by the person assigned to each invoice's job, on the same basis
   * as `revenueCents`, largest first (ADR-0042 B5). A null person is work with nobody assigned.
   * The items add up to `revenueCents`. Optional: older Core omits it.
   */
  byProfile: z.array(z.object({
    profileId: uuid.nullable(),
    name: z.string().nullable(),
    revenueCents: z.number().int(),
  })).optional(),
})

/** How an invoice was paid, in the Panel's words (ADR-0042 B1). */
export const paymentMethodSchema = z.enum(['card', 'cash', 'bank_transfer', 'other'])
export type PaymentMethod = z.infer<typeof paymentMethodSchema>

/** Kinds Core sends in Overview "needs you" (ADR-0042 D3). */
export const needsAttentionKindSchema = z.enum(['invoice_overdue', 'review_reply', 'quote_stale'])
export type NeedsAttentionKind = z.infer<typeof needsAttentionKindSchema>

export const overviewSchema = z.object({
  money: paymentsSummarySchema.extend({
    keepForBasCents: z.number().int(),
    /** Unpaid balance of invoices due within 30 days, overdue included: money in only (ADR-0042 B2). */
    expectedNext30Cents: z.number().int().optional(),
    expectedNext30Count: z.number().int().nonnegative().optional(),
    /** `paidThisMonthCents - keepForBasCents`, month basis like the tile. */
    afterBasCents: z.number().int().optional(),
    /**
     * Paid invoice totals last month, cut to the same day of the month (ADR-0042 B4). `null` when
     * nothing was paid in that window. "Owed" is a point-in-time figure and has no comparison.
     */
    paidPreviousMonthToDateCents: z.number().int().nullable().optional(),
  }),
  today: z.array(z.object({
    jobId: uuid,
    title: z.string(),
    suburb: z.string().nullable(),
    scheduledAt: isoDateTime.nullable(),
    status: z.string(),
    profileId: uuid.nullable(),
    profileName: z.string().nullable(),
  })),
  needsAttention: z.array(z.object({
    kind: needsAttentionKindSchema,
    id: uuid,
    label: z.string(),
    /** Second line: customer name, amount owing or quote age (ADR-0042 B1). Optional: older Core omits it. */
    detail: z.string().nullable().optional(),
  })),
  recentPayments: z.array(z.object({
    invoiceId: uuid,
    amountCents: z.number().int(),
    paidAt: isoDateTime,
    customerName: z.string().nullable(),
    /** ADR-0042 B1. Optional: older Core omits them. */
    invoiceNumber: z.string().optional(),
    method: paymentMethodSchema.nullable().optional(),
  })),
})

/** Customer and notes on a schedule card (ADR-0042 B1). Optional: older Core omits them. */
const scheduleJobExtras = {
  customerId: uuid.nullable().optional(),
  customerName: z.string().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
}

/**
 * Licence and insurance state of a person, by the assignment rule (`blockingDocuments`).
 * `expiring` means a document ends within 60 days. Status only, never document details.
 */
export const licenceStatusSchema = z.enum(['ok', 'expiring', 'blocked', 'none_on_file'])
export type LicenceStatus = z.infer<typeof licenceStatusSchema>

export const schedulePersonSchema = z.object({
  profileId: uuid,
  name: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  licenceStatus: licenceStatusSchema,
  licenceExpiresAt: isoDateTime.nullable(),
})

export const scheduleResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  days: z.array(z.object({
    day: z.string(),
    people: z.array(z.object({
      profileId: uuid,
      name: z.string(),
      jobs: z.array(z.object({
        jobId: uuid,
        title: z.string(),
        suburb: z.string().nullable(),
        status: z.string(),
        scheduledAt: isoDateTime.nullable(),
        ...scheduleJobExtras,
      })),
    })),
  })),
  unassigned: z.array(z.object({
    jobId: uuid,
    title: z.string(),
    suburb: z.string().nullable(),
    scheduledAt: isoDateTime.nullable(),
    status: z.string(),
    ...scheduleJobExtras,
  })),
  /** Every active profile, including people with no jobs in range (ADR-0042 B1). Optional: older Core omits it. */
  people: z.array(schedulePersonSchema).optional(),
})

export const quotesSummarySchema = z.object({
  winRate: z.number().nullable(),
  waitingCents: z.number().int(),
  averageReplyHours: z.number().nullable(),
  exclusions: z.array(z.string()),
  /** How many customers "Nudge" would text now (ADR-0042 D6). Optional: older Core omits it. */
  nudgeEligibleCount: z.number().int().nonnegative().optional(),
  /**
   * ADR-0042 B4. With these fields present, `winRate` and `averageReplyHours` cover the month to
   * date (`periodFrom` to `periodTo`) by decision date: the first accepted, declined or expired
   * event. Older Core omits them, and its figures are all time.
   */
  periodFrom: dayString.optional(),
  periodTo: dayString.optional(),
  /** Quotes sent and still waiting for an answer (the count behind `waitingCents`). */
  waitingCount: z.number().int().nonnegative().optional(),
  /** Average total of quotes accepted in the period; `null` when none were. */
  averageWonCents: z.number().int().nullable().optional(),
  /** The previous month cut to the same day; `null` when nothing was decided in that window. */
  previous: z.object({
    winRate: z.number().nullable(),
    averageReplyHours: z.number().nullable(),
    averageWonCents: z.number().int().nullable(),
  }).nullable().optional(),
  /**
   * Quotes accepted this month to date, by decision date like `winRate` (ADR-0042 B5): how many,
   * their total, and the five largest. The job title falls back to the first quote item.
   */
  won: z.object({
    count: z.number().int().nonnegative(),
    totalCents: z.number().int(),
    items: z.array(z.object({
      quoteId: uuid,
      customerName: z.string().nullable(),
      jobTitle: z.string().nullable(),
      totalCents: z.number().int(),
    })).max(5),
  }).optional(),
})

export const quoteListItemSchema = z.object({
  id: uuid,
  customerName: z.string().nullable(),
  state: z.enum(['notOpened', 'opened', 'accepted', 'declined', 'expired']),
  totalCents: z.number().int(),
  openedCount: z.number().int(),
  sentAt: isoDateTime.nullable(),
  lastOpenedAt: isoDateTime.nullable(),
  /** ADR-0042 B1. Optional: older Core omits them. Job title falls back to the first quote item. */
  customerId: uuid.optional(),
  jobTitle: z.string().nullable().optional(),
  suburb: z.string().nullable().optional(),
})

export const reviewsSummarySchema = z.object({
  averageRating: z.number().nullable(),
  count: z.number().int(),
  needsReplyCount: z.number().int(),
  /** Review counts for 5, 4, 3, 2 and 1 stars, over all reviews (ADR-0042 B1). Optional: older Core omits it. */
  distribution: z.tuple([
    z.number().int().nonnegative(), z.number().int().nonnegative(), z.number().int().nonnegative(),
    z.number().int().nonnegative(), z.number().int().nonnegative(),
  ]).optional(),
  /** Reviews per person on the reviewed job, for the tradie filter (ADR-0042 B1). */
  byProfile: z.array(z.object({ profileId: uuid, name: z.string(), count: z.number().int().nonnegative() })).optional(),
})

export const reviewListItemSchema = z.object({
  id: uuid,
  rating: z.number().int().min(1).max(5),
  body: z.string().nullable(),
  customerName: z.string().nullable(),
  reply: z.string().nullable(),
  createdAt: isoDateTime,
  profileId: uuid.nullable(),
  /** From the reviewed job (ADR-0042 B1). Optional: older Core omits them. */
  profileName: z.string().nullable().optional(),
  suburb: z.string().nullable().optional(),
  jobTitle: z.string().nullable().optional(),
})

/**
 * One row of a customer's history: a job and its invoice (ADR-0042 B1).
 * Core always sends amounts; Business sends `null` amounts to roles that may not see money.
 */
export const customerJobSchema = z.object({
  jobId: uuid,
  title: z.string(),
  status: z.string(),
  scheduledAt: isoDateTime.nullable(),
  completedAt: isoDateTime.nullable(),
  invoice: z.object({
    number: z.string(),
    status: z.string(),
    totalCents: z.number().int().nullable(),
    owedCents: z.number().int().nullable(),
  }).nullable(),
})

export const dayStringSchema = dayString

export const reportPeriodSchema = z.enum(['week', 'month', 'quarter', 'year'])
export type ReportPeriod = z.infer<typeof reportPeriodSchema>

export const invoiceStatusFilterSchema = z.enum(['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID'])

/** `owing=true` keeps customers with an unpaid balance; filtered by Core so paging stays correct (ADR-0042 B2). */
export const listCustomersQuerySchema = cursorQuerySchema.extend({
  owing: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
})

export const listInvoicesQuerySchema = cursorQuerySchema.extend({
  status: invoiceStatusFilterSchema.optional(),
})

export const reportsQuerySchema = z.object({
  period: reportPeriodSchema.default('month'),
  from: dayStringSchema.optional(),
})

export const scheduleQuerySchema = z.object({
  from: dayStringSchema,
  to: dayStringSchema,
})

export const quoteStateSchema = z.enum(['notOpened', 'opened', 'accepted', 'declined', 'expired'])

export const listQuotesQuerySchema = cursorQuerySchema.extend({
  state: quoteStateSchema.optional(),
})

export const listReviewsQuerySchema = cursorQuerySchema.extend({
  needsReply: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  profileId: uuid.optional(),
})

export const updateCustomerNotesBodySchema = z.object({
  notes: z.string().max(5000),
})

export const assignJobBodySchema = z.object({
  profileId: uuid,
  day: dayStringSchema,
})

export const replyToReviewBodySchema = z.object({
  reply: z.string().trim().min(1).max(2000),
})

export const okResponseSchema = z.object({ ok: z.literal(true) })

export const nudgeQuotesResponseSchema = z.object({
  nudged: z.number().int().nonnegative(),
})

export const remindInvoiceResponseSchema = z.object({
  messageId: z.string().min(1),
})

export const panelProfileSchema = z.object({
  id: uuid,
  orgId: uuid,
  orgName: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  displayName: z.string(),
})

export const panelContextResponseSchema = z.object({
  profiles: z.array(panelProfileSchema),
  /** Name of the organisation for the `profileId` query param, when it belongs to the account. */
  orgName: z.string().nullable(),
})

export const cursorPageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: uuid.nullable(),
  })

export type CreateJobFromEnquiryBody = z.infer<typeof createJobFromEnquiryBodySchema>
export type CreateJobFromEnquiryResponse = z.infer<typeof createJobFromEnquiryResponseSchema>
export type SendSmsBody = z.infer<typeof sendSmsBodySchema>
export type SendSmsResponse = z.infer<typeof sendSmsResponseSchema>
export type StartPaymentBody = z.infer<typeof startPaymentBodySchema>
export type StartPaymentResponse = z.infer<typeof startPaymentResponseSchema>
export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type CustomerDetail = z.infer<typeof customerDetailSchema>
export type PaymentsSummary = z.infer<typeof paymentsSummarySchema>
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>
export type ReportsSummary = z.infer<typeof reportsSummarySchema>
export type Overview = z.infer<typeof overviewSchema>
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>
export type QuotesSummary = z.infer<typeof quotesSummarySchema>
export type QuoteListItem = z.infer<typeof quoteListItemSchema>
export type ReviewsSummary = z.infer<typeof reviewsSummarySchema>
export type ReviewListItem = z.infer<typeof reviewListItemSchema>
export type CustomerJob = z.infer<typeof customerJobSchema>
export type SchedulePerson = z.infer<typeof schedulePersonSchema>
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>
export type ReportsQuery = z.infer<typeof reportsQuerySchema>
export type ScheduleQuery = z.infer<typeof scheduleQuerySchema>
export type ListQuotesQuery = z.infer<typeof listQuotesQuerySchema>
export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>
export type AssignJobBody = z.infer<typeof assignJobBodySchema>
export type PanelProfile = z.infer<typeof panelProfileSchema>
export type PanelContextResponse = z.infer<typeof panelContextResponseSchema>
