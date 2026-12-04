/**
 * Zod contracts for Business Panel Native routes (ADR-0035 / Panel API spec §6 Native + §8).
 * Facade routes (customers, schedule, payments, …) are intentionally omitted.
 */
import { z } from 'zod'
import { apiErrorSchema } from './api-error'
import { overviewSchema } from './core-internal'

export { apiErrorSchema }

const uuid = z.string().uuid()
const isoDateTime = z.string().datetime({ offset: true })
const cursorLimit = z.coerce.number().int().min(1).max(100).default(50)

export const panelErrorCodes = [
  'UNAUTHORIZED',
  'FORBIDDEN_ROLE',
  'FORBIDDEN_ORIGIN',
  'PLAN_REQUIRED',
  'TEMPLATE_REQUIRED',
  'NOT_FOUND',
  'PROFILE_CHANGED',
  'VALIDATION',
  'INTERNAL',
  'CORE_UNREACHABLE',
  'CORE_UNAVAILABLE',
  'CORE_AUTH',
  'CONFLICT',
  'PRECONDITION_REQUIRED',
  'RATE_LIMITED',
] as const

export type PanelErrorCode = (typeof panelErrorCodes)[number]

/** Documented for a later Insights ADR — not used by Native routes in ADR-0035. */
export const DOCUMENTED_PLAN_FLAG_INSIGHTS = 'insights' as const

// —— Session ——
export const planFlagsSummarySchema = z.object({
  /** True when the `website` entitlement is on (Native routes gate on this). */
  website: z.boolean(),
  /** Raw entitlement flags as cached from core (booleans or numeric limits). */
  flags: z.record(z.string(), z.union([z.boolean(), z.number()])),
})

export const meProfileSchema = z.object({
  id: uuid,
  orgId: uuid,
  orgName: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  displayName: z.string(),
})

export const meResponseSchema = z.object({
  accountId: uuid,
  profileId: uuid,
  orgId: uuid,
  role: z.enum(['owner', 'manager', 'tradie']),
  expiresAt: isoDateTime,
  /** Active organisation name (core). Null when core could not be reached. */
  orgName: z.string().nullable(),
  plan: planFlagsSummarySchema,
  /** Profiles this account can switch to (core panel-context). Empty when core is unavailable. */
  profiles: z.array(meProfileSchema),
})

export const switchProfileBodySchema = z.object({ profileId: uuid })

export const switchProfileResponseSchema = z.object({
  activeProfile: z.object({
    id: uuid,
    orgId: uuid,
    orgName: z.string(),
    role: z.string(),
  }),
})

export const templateCheckoutResponseSchema = z.object({ url: z.string().url() })

export const overviewResponseSchema = z.object({
  /**
   * Core overview (money, today's jobs, needs attention, recent payments).
   * For managers Business sends `money: null`, no recent payments and no overdue-invoice tasks (ADR-0042 D11).
   */
  core: overviewSchema.extend({ money: overviewSchema.shape.money.nullable() }),
  /** Native counts from the Business database. */
  native: z.object({
    enquiriesNew: z.number().int().nonnegative(),
    enquiriesTotal: z.number().int().nonnegative(),
    viewsLast7Days: z.number().int().nonnegative(),
    sitesLive: z.number().int().nonnegative(),
    /** Month to date by UTC traffic day, and the latest publish (ADR-0042 B3). Optional: older Business omits them. */
    viewsThisMonth: z.number().int().nonnegative().optional(),
    requestsThisMonth: z.number().int().nonnegative().optional(),
    lastPublishedAt: isoDateTime.nullable().optional(),
  }),
})

// —— Sites ——
export const siteSummarySchema = z.object({
  id: uuid,
  slug: z.string(),
  templateId: z.string(),
  status: z.enum(['draft', 'live', 'suspended', 'archived']),
  publishedVersionId: uuid.nullable(),
  draftRevision: z.number().int().nonnegative(),
  updatedAt: isoDateTime,
})

export const siteDetailSchema = siteSummarySchema.extend({
  draft: z.unknown(),
  domainSummary: z
    .object({
      primaryHostname: z.string().nullable(),
      status: z.string().nullable(),
    })
    .optional(),
})

/** Platform slug: lowercase, 3–63 chars, starts/ends alphanumeric (matches sites_slug_check). */
export const siteSlugSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, 'Choose a short address with letters, numbers and hyphens')

export const createSiteBodySchema = z.object({
  slug: siteSlugSchema,
  templateId: z.string().min(1),
})

export const createSiteResponseSchema = z.object({
  id: uuid,
  slug: z.string(),
  templateId: z.string(),
  status: z.enum(['draft', 'live', 'suspended', 'archived']),
  draftRevision: z.number().int().nonnegative(),
})

export const saveDraftResponseSchema = z.object({
  ok: z.literal(true),
  draftRevision: z.number().int().positive(),
})

export const switchTemplateBodySchema = z.object({ templateId: z.string().min(1) })
export const switchTemplateResponseSchema = z.object({
  ok: z.literal(true),
  templateId: z.string(),
  draftRevision: z.number().int().positive(),
})

export const publishSiteResponseSchema = z.object({
  versionId: uuid,
  number: z.number().int().positive(),
  status: z.literal('queued'),
})

export const siteVersionSchema = z.object({
  id: uuid,
  number: z.number().int().positive(),
  status: z.enum(['queued', 'building', 'succeeded', 'failed']),
  createdAt: isoDateTime,
  builtAt: isoDateTime.nullable().optional(),
  buildError: z.string().nullable().optional(),
})

export const siteVersionsResponseSchema = z.object({
  items: z.array(siteVersionSchema),
  nextCursor: z.string().nullable(),
})

export const rollbackSiteBodySchema = z.object({
  versionId: uuid,
})

// —— Assets ——
export const createAssetBodySchema = z.object({
  kind: z.enum(['photo', 'logo', 'document']),
  contentType: z.string().min(1).max(200),
  altText: z.string().max(500).optional(),
  bytes: z.number().int().nonnegative().optional(),
})

export const createAssetResponseSchema = z.object({
  assetId: uuid,
  uploadUrl: z.string().url(),
  r2Key: z.string(),
  expiresAt: isoDateTime,
})

export const completeAssetBodySchema = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().nonnegative(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
})

export const assetSchema = z.object({
  id: uuid,
  siteId: uuid,
  kind: z.enum(['photo', 'logo', 'document']),
  r2Key: z.string(),
  altText: z.string().nullable(),
  contentType: z.string().nullable(),
  sha256: z.string().nullable(),
  bytes: z.number().int().nonnegative(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  createdAt: isoDateTime,
})

export const assetsListResponseSchema = z.object({
  items: z.array(assetSchema),
  nextCursor: z.string().nullable(),
})

// —— Domains ——
export const dnsRecordSchema = z.object({
  type: z.enum(['A', 'CNAME', 'TXT']),
  name: z.string(),
  value: z.string(),
})

export const domainSchema = z.object({
  id: uuid,
  hostname: z.string(),
  status: z.enum(['pending', 'verifying', 'active', 'error', 'removed']),
  sslStatus: z.string().nullable(),
  errorCode: z.string().nullable(),
  isPrimary: z.boolean(),
  dnsRecords: z.array(dnsRecordSchema),
  lastCheckedAt: isoDateTime.nullable().optional(),
  verifiedAt: isoDateTime.nullable().optional(),
})

export const domainsListResponseSchema = z.object({ items: z.array(domainSchema) })

export const createDomainBodySchema = z.object({
  hostname: z
    .string()
    .min(3)
    .max(253)
    .transform((h) => h.trim().toLowerCase())
    .refine((h) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h), {
      message: 'Invalid hostname',
    }),
})

// —— Enquiries ——
export const enquiryKindSchema = z.enum(['booking', 'quote'])
export const enquiryStatusSchema = z.enum(['new', 'replied', 'quoted', 'booked', 'closed', 'spam'])
export const enquiryClosedReasonSchema = z.enum([
  'no_reply',
  'spam',
  'lost',
  'not_interested',
  'duplicate',
  'other',
])

export const enquiryListItemSchema = z.object({
  id: uuid,
  siteId: uuid,
  kind: enquiryKindSchema,
  name: z.string().nullable(),
  phone: z.string().nullable(),
  status: enquiryStatusSchema,
  source: z.string().nullable(),
  pagePath: z.string().nullable(),
  preferredTime: isoDateTime.nullable(),
  photoCount: z.number().int().nonnegative(),
  createdAt: isoDateTime,
  repliedAt: isoDateTime.nullable(),
  /** First 120 characters of the message; `null` once redacted (ADR-0042 B3). Optional: older Business omits it. */
  messagePreview: z.string().max(120).nullable().optional(),
})

export const enquiriesListQuerySchema = z.object({
  status: enquiryStatusSchema.optional(),
  siteId: uuid.optional(),
  q: z.string().max(200).optional(),
  limit: cursorLimit,
  cursor: z.string().optional(),
})

export const enquiriesListResponseSchema = z.object({
  items: z.array(enquiryListItemSchema),
  nextCursor: z.string().nullable(),
})

export const enquiryDetailSchema = enquiryListItemSchema.extend({
  message: z.string(),
  email: z.string().nullable(),
  customerId: uuid.nullable(),
  jobId: uuid.nullable(),
  closedReason: enquiryClosedReasonSchema.nullable(),
  photos: z.array(
    z.object({
      id: uuid,
      r2Key: z.string(),
      bytes: z.number().int().nonnegative(),
    }),
  ),
})

export const enquiryReplyBodySchema = z.object({
  text: z.string().min(1).max(480),
})

export const enquiryCloseBodySchema = z.object({
  reason: enquiryClosedReasonSchema,
})

export const enquiryAcceptResponseSchema = z.object({
  status: z.literal('booked'),
  customerId: uuid,
  jobId: uuid,
})

export const enquiryQuoteResponseSchema = z.object({
  status: z.literal('quoted'),
})

export const enquiryReplyResponseSchema = z.object({
  status: z.literal('replied'),
  repliedAt: isoDateTime,
})

export const enquiryCloseResponseSchema = z.object({
  status: z.enum(['closed', 'spam']),
  closedReason: enquiryClosedReasonSchema,
})

// —— Traffic ——
export const trafficRangeSchema = z.enum(['7d', '30d', '12m'])
export const trafficQuerySchema = z.object({
  siteId: uuid.optional(),
  range: trafficRangeSchema.default('30d'),
  compare: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
})

export const trafficTotalsSchema = z.object({
  visits: z.number().int().nonnegative(),
  calls: z.number().int().nonnegative(),
  requests: z.number().int().nonnegative(),
  bookings: z.number().int().nonnegative(),
  paidOnlineCents: z.number().int().nonnegative(),
  bySource: z.record(z.string(), z.number().int().nonnegative()),
})

export const trafficSummaryResponseSchema = z.object({
  range: trafficRangeSchema,
  current: trafficTotalsSchema,
  previous: trafficTotalsSchema.nullable(),
  /** Visits per UTC day across the current range, zero-filled (ADR-0042 B3). Optional: older Business omits it. */
  series: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    visits: z.number().int().nonnegative(),
  })).optional(),
})

// —— Templates ——
/**
 * GET /v1/templates (ADR-0042 B3). `current` when any of the org's sites uses the template.
 * `priceCents` is what checkout charges; it is not marked as including GST.
 */
export const templateListItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  trades: z.array(z.string()),
  tier: z.enum(['free', 'paid']),
  previewImages: z.array(z.string()),
  owned: z.boolean(),
  description: z.string().nullable(),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  current: z.boolean(),
})

export const templatesListResponseSchema = z.object({
  templates: z.array(templateListItemSchema),
})

export const trafficBreakdownQuerySchema = z.object({
  siteId: uuid.optional(),
  by: z.enum(['page', 'device']),
})

export const trafficBreakdownResponseSchema = z.object({
  by: z.enum(['page', 'device']),
  items: z.array(z.object({ key: z.string(), count: z.number().int().nonnegative() })),
  windowDays: z.literal(90),
})

// —— Public ingest ——
export const publicEnquiryBodySchema = z.object({
  hostname: z.string().min(1).max(253).optional(),
  name: z.string().min(1).max(120),
  phone: z.string().min(5).max(40),
  message: z.string().min(1).max(4000),
  email: z.string().email().optional(),
  kind: enquiryKindSchema.default('quote'),
  preferredTime: isoDateTime.optional(),
  source: z.enum(['search', 'direct', 'social', 'tradiemate', 'referral', 'other']).optional(),
  pagePath: z.string().max(500).optional(),
  visitorHash: z.string().min(8).max(128).optional(),
})

export const publicEnquiryResponseSchema = z.object({
  id: uuid,
  status: z.literal('new'),
})

export const publicTrackBodySchema = z.object({
  hostname: z.string().min(1).max(253).optional(),
  kind: z.enum(['view', 'call_tap', 'quote_request', 'booking', 'payment']),
  path: z.string().max(500).optional(),
  source: z.enum(['search', 'direct', 'social', 'tradiemate', 'referral', 'other']).optional(),
  device: z.enum(['mobile', 'tablet', 'desktop', 'other']).optional(),
  visitorHash: z.string().min(8).max(128),
})

export const publicTrackResponseSchema = z.object({ ok: z.literal(true) })

export type MeResponse = z.infer<typeof meResponseSchema>
export type OverviewResponse = z.infer<typeof overviewResponseSchema>
export type SiteDetail = z.infer<typeof siteDetailSchema>
export type EnquiryDetail = z.infer<typeof enquiryDetailSchema>
export type TrafficSummaryResponse = z.infer<typeof trafficSummaryResponseSchema>
export type TemplateListItem = z.infer<typeof templateListItemSchema>
export type TemplatesListResponse = z.infer<typeof templatesListResponseSchema>
export type PublicEnquiryBody = z.infer<typeof publicEnquiryBodySchema>
export type PublicTrackBody = z.infer<typeof publicTrackBodySchema>
