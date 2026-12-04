import { z } from 'zod'
import {
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  okResponseSchema,
  paymentsSummarySchema,
  remindInvoiceResponseSchema,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

const cursorPage = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() })

export const customersPageSchema = cursorPage(customerSummarySchema)
export const invoicesPageSchema = cursorPage(invoiceListItemSchema)
export const customerJobsPageSchema = cursorPage(customerJobSchema)
export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type CustomerDetail = z.infer<typeof customerDetailSchema>
export type CustomerJob = z.infer<typeof customerJobSchema>
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>
export type PaymentsSummary = z.infer<typeof paymentsSummarySchema>

/** `owing=true` keeps only customers with an unpaid balance; Core filters so paging stays correct (ADR-0042 B2). */
export function fetchCustomers(cursor?: string, owing?: boolean) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (owing) params.set('owing', 'true')
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/customers${qs}`, undefined, { schema: customersPageSchema })
}

/** Customer history: jobs and invoices (ADR-0042 B1). Business nulls invoice amounts for managers. */
export function fetchCustomerJobs(id: string, cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/customers/${id}/jobs${qs}`, undefined, { schema: customerJobsPageSchema })
}

export function fetchCustomer(id: string) {
  return request(`/v1/customers/${id}`, undefined, { schema: customerDetailSchema })
}

export function fetchPaymentsSummary() {
  return request('/v1/payments/summary', undefined, { schema: paymentsSummarySchema })
}

export function fetchInvoices(cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/payments/invoices${qs}`, undefined, { schema: invoicesPageSchema })
}

export function saveCustomerNotes(id: string, notes: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/customers/${id}/notes`, {
    method: 'PUT', body: JSON.stringify({ notes }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}

export function remindInvoice(id: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/payments/invoices/${id}/remind`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: remindInvoiceResponseSchema, idempotencyKey })
}
// —— Wave 2/3 reads ——
import {
  overviewResponseSchema,
  quotesSummarySchema,
  quoteListItemSchema,
  reportsSummarySchema,
  reviewsSummarySchema,
  reviewListItemSchema,
  scheduleResponseSchema,
  nudgeQuotesResponseSchema,
  replyToReviewBodySchema,
  assignJobBodySchema,
} from '@tradiemate/contracts/panel'

export const quotesPageSchema = cursorPage(quoteListItemSchema)
export const reviewsPageSchema = cursorPage(reviewListItemSchema)
export type OverviewResponse = z.infer<typeof overviewResponseSchema>
/** Core part of `/v1/overview`; `money` is null for managers (ADR-0042 D11). */
export type Overview = OverviewResponse['core']
export type ReportsSummary = z.infer<typeof reportsSummarySchema>
export type QuotesSummary = z.infer<typeof quotesSummarySchema>
export type QuoteListItem = z.infer<typeof quoteListItemSchema>
export type ReviewsSummary = z.infer<typeof reviewsSummarySchema>
export type ReviewListItem = z.infer<typeof reviewListItemSchema>
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>

export function fetchOverview() {
  return request('/v1/overview', undefined, { schema: overviewResponseSchema })
}
export function fetchReports(period: string) {
  return request(`/v1/reports?period=${encodeURIComponent(period)}`, undefined, { schema: reportsSummarySchema })
}
export function fetchQuotesSummary() {
  return request('/v1/quotes/summary', undefined, { schema: quotesSummarySchema })
}
export function fetchQuotes(cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/quotes${qs}`, undefined, { schema: quotesPageSchema })
}
export function fetchReviewsSummary() {
  return request('/v1/reviews/summary', undefined, { schema: reviewsSummarySchema })
}
export function fetchReviews(cursor?: string, profileId?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (profileId) params.set('profileId', profileId)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/reviews${qs}`, undefined, { schema: reviewsPageSchema })
}
export function fetchSchedule(from: string, to: string) {
  return request(`/v1/schedule?from=${from}&to=${to}`, undefined, { schema: scheduleResponseSchema })
}

// —— Facade writes ——
export function nudgeQuotes(expectedProfileId: string, idempotencyKey: string) {
  return request('/v1/quotes/nudge', {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: nudgeQuotesResponseSchema, idempotencyKey })
}
export function replyToReview(id: string, reply: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/reviews/${id}/reply`, {
    method: 'PUT', body: JSON.stringify({ reply }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}
/** Assigns the job to `profileId` on `day` (YYYY-MM-DD, business timezone). Both are required (ADR-0042 D2). */
export function assignJob(jobId: string, profileId: string, day: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/jobs/${jobId}/assignment`, {
    method: 'PUT', body: JSON.stringify({ profileId, day }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}
export { replyToReviewBodySchema, assignJobBodySchema }
