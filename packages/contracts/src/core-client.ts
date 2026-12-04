import type { StorefrontSnapshot } from './events'
import type { EntitlementKey } from '@tradiemate/domain'
import type {
  CreateJobFromEnquiryBody,
  CreateJobFromEnquiryResponse,
  SendSmsBody,
  SendSmsResponse,
  StartPaymentBody,
  StartPaymentResponse,
  CustomerSummary,
  CustomerDetail,
  CustomerJob,
  PaymentsSummary,
  InvoiceListItem,
  ReportsSummary,
  Overview,
  ScheduleResponse,
  QuotesSummary,
  QuoteListItem,
  ReviewsSummary,
  ReviewListItem,
  PanelContextResponse,
} from './core-internal'

/**
 * Client for calling the core internal API from the business service (ADR-0006 / ADR-0036).
 * Business never reads core tables; every call is org-scoped via `/internal/orgs/:orgId/...`.
 */

export type OrgEntitlements = {
  orgId: string
  version: number
  flags: Partial<Record<EntitlementKey, boolean | number>> & Record<string, boolean | number>
}

export type SendSmsInput = SendSmsBody & { orgId: string; idempotencyKey: string }
export type CreateJobFromEnquiryInput = CreateJobFromEnquiryBody & { orgId: string; idempotencyKey: string }
export type StartPaymentInput = StartPaymentBody & { orgId: string; idempotencyKey: string }

/** Optional audit context forwarded as X-Actor-Profile-Id / X-Request-Id. */
export type CoreCallContext = { actorProfileId?: string; requestId?: string }

export type SwitchProfileInput = {
  kind: 'cookie' | 'bearer'
  credential: string
  profileId: string
}

export type CustomerSummaryDto = CustomerSummary
export type CustomerDetailDto = CustomerDetail
export type CustomerJobDto = CustomerJob
export type PaymentsSummaryDto = PaymentsSummary
export type InvoiceListItemDto = InvoiceListItem
export type ReportsSummaryDto = ReportsSummary
export type OverviewDto = Overview
export type ScheduleResponseDto = ScheduleResponse
export type QuotesSummaryDto = QuotesSummary
export type QuoteListItemDto = QuoteListItem
export type ReviewsSummaryDto = ReviewsSummary
export type ReviewListItemDto = ReviewListItem
export type CursorPage<T> = { items: T[]; nextCursor: string | null }

export interface CoreApiClient {
  /** GET /internal/orgs/:id/entitlements — source of truth for plan entitlements. */
  getOrgEntitlements(orgId: string): Promise<OrgEntitlements>
  getStorefrontStatus?(orgId: string): Promise<{ active: boolean; publicationEpoch: number }>
  getStorefrontSnapshot?(orgId: string): Promise<StorefrontSnapshot>
  listActiveOrgs?(cursor?: string): Promise<CursorPage<{ id: string; version: number }>>

  /** POST /internal/orgs/:orgId/jobs/from-enquiry */
  createJobFromEnquiry(input: CreateJobFromEnquiryInput): Promise<CreateJobFromEnquiryResponse>

  /** POST /internal/orgs/:orgId/payments/start */
  startPayment(input: StartPaymentInput): Promise<StartPaymentResponse>

  /** POST /internal/orgs/:orgId/sms — required once Internal API v2 ships (ADR-0036). */
  sendSms(input: SendSmsInput): Promise<SendSmsResponse>

  /** Facade reads (ADR-0036 phases 2–3). */
  listCustomers(orgId: string, query?: { cursor?: string; limit?: number; owing?: boolean }): Promise<CursorPage<CustomerSummaryDto>>
  getCustomer(orgId: string, customerId: string): Promise<CustomerDetailDto>
  /** GET /internal/orgs/:orgId/customers/:id/jobs: the customer's jobs and invoices (ADR-0042 B1). */
  listCustomerJobs(orgId: string, customerId: string, query?: { cursor?: string; limit?: number }): Promise<CursorPage<CustomerJobDto>>
  getPaymentsSummary(orgId: string): Promise<PaymentsSummaryDto>
  listInvoices(orgId: string, query?: { status?: string; cursor?: string; limit?: number }): Promise<CursorPage<InvoiceListItemDto>>
  getReports(orgId: string, query: { period: string; from?: string }): Promise<ReportsSummaryDto>
  getOverview(orgId: string): Promise<OverviewDto>
  getSchedule(orgId: string, query: { from: string; to: string }): Promise<ScheduleResponseDto>
  getQuotesSummary(orgId: string): Promise<QuotesSummaryDto>
  listQuotes(orgId: string, query?: { state?: string; cursor?: string; limit?: number }): Promise<CursorPage<QuoteListItemDto>>
  getReviewsSummary(orgId: string): Promise<ReviewsSummaryDto>
  listReviews(
    orgId: string,
    query?: { needsReply?: boolean; profileId?: string; cursor?: string; limit?: number },
  ): Promise<CursorPage<ReviewListItemDto>>
  /** GET /internal/accounts/:accountId/panel-context */
  getPanelContext(accountId: string, query?: { profileId?: string }): Promise<PanelContextResponse>

  /** Facade writes (phase 3b). Every write carries an Idempotency-Key. */
  updateCustomerNotes(orgId: string, customerId: string, notes: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ ok: true }>
  assignJob(orgId: string, jobId: string, body: { profileId: string; day: string }, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ ok: true }>
  nudgeQuotes(orgId: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ nudged: number }>
  replyToReview(orgId: string, reviewId: string, reply: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ ok: true }>
  remindInvoice(orgId: string, invoiceId: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ messageId: string }>

  /**
   * POST /auth/profile on core (public session API) with the caller's own credential.
   * Core owns profile switching; the Panel only forwards the user's cookie/bearer.
   */
  switchProfile(input: SwitchProfileInput): Promise<{ activeProfile: { id: string; orgId: string; orgName: string; role: string } }>
}

const notWired = (name: string) => async (): Promise<never> => {
  throw new Error(`CoreApiClient.${name} is not wired in this client`)
}

/** Stub for clients that only need entitlements (worker, tests). Every call rejects. */
export function unsupportedCoreFacade(): Pick<
  CoreApiClient,
  | 'listCustomers' | 'getCustomer' | 'listCustomerJobs' | 'getPaymentsSummary' | 'listInvoices' | 'getReports'
  | 'getOverview' | 'getSchedule' | 'getQuotesSummary' | 'listQuotes' | 'getReviewsSummary'
  | 'listReviews' | 'getPanelContext' | 'updateCustomerNotes' | 'assignJob' | 'nudgeQuotes'
  | 'replyToReview' | 'remindInvoice' | 'switchProfile'
> {
  return {
    listCustomers: notWired('listCustomers'),
    getCustomer: notWired('getCustomer'),
    listCustomerJobs: notWired('listCustomerJobs'),
    getPaymentsSummary: notWired('getPaymentsSummary'),
    listInvoices: notWired('listInvoices'),
    getReports: notWired('getReports'),
    getOverview: notWired('getOverview'),
    getSchedule: notWired('getSchedule'),
    getQuotesSummary: notWired('getQuotesSummary'),
    listQuotes: notWired('listQuotes'),
    getReviewsSummary: notWired('getReviewsSummary'),
    listReviews: notWired('listReviews'),
    getPanelContext: notWired('getPanelContext'),
    updateCustomerNotes: notWired('updateCustomerNotes'),
    assignJob: notWired('assignJob'),
    nudgeQuotes: notWired('nudgeQuotes'),
    replyToReview: notWired('replyToReview'),
    remindInvoice: notWired('remindInvoice'),
    switchProfile: notWired('switchProfile'),
  }
}
