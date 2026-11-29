import type { EntitlementKey } from '@tradiemate/domain'

/**
 * Client gọi core internal API từ business service (ADR-0006, "Website to core"
 * + "Pull when it matters"). Chỉ đọc; business không bao giờ ghi vào DB core.
 *
 * Triển khai HTTP thật sẽ nằm trong business service; đây là contract + kiểu.
 */

export type OrgEntitlements = {
  orgId: string
  version: number
  flags: Partial<Record<EntitlementKey, boolean | number>> & Record<string, boolean | number>
}

export interface CoreApiClient {
  /** GET /internal/orgs/:id/entitlements — nguồn sự thật cho quyền theo gói. */
  getOrgEntitlements(orgId: string): Promise<OrgEntitlements>
  /** Tạo khách + job ở core khi enquiry được chấp nhận. */
  createJobFromEnquiry(input: CreateJobFromEnquiryInput): Promise<{ jobId: string; customerId: string }>
  /** Bắt đầu một Stripe payment cho hoá đơn ở core. */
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
