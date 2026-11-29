import type { EntitlementKey } from '@tradiemate/domain'

/**
 * Client for calling the core internal API from the business service (ADR-0006, "Website to core"
 * + "Pull when it matters"). The business service has read-only access to core data.
 *
 * The business service implements HTTP. This file defines the contract and types.
 */

export type OrgEntitlements = {
  orgId: string
  version: number
  flags: Partial<Record<EntitlementKey, boolean | number>> & Record<string, boolean | number>
}

export interface CoreApiClient {
  /** GET /internal/orgs/:id/entitlements — source of truth for plan entitlements. */
  getOrgEntitlements(orgId: string): Promise<OrgEntitlements>
  /** Create the customer and job in core when an enquiry is accepted. */
  createJobFromEnquiry(input: CreateJobFromEnquiryInput): Promise<{ jobId: string; customerId: string }>
  /** Start a Stripe payment for an invoice in core. */
  startPayment(input: { orgId: string; invoiceId: string }): Promise<{ clientSecret: string }>
}

export type CreateJobFromEnquiryInput = {
  orgId: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  suburb?: string
  message: string
  photoKeys?: string[]
}
