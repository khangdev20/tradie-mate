import type { SessionRole } from '@tradiemate/auth'
import type { CustomerDetail, CustomerJob, CustomerSummary, Overview } from '@tradiemate/contracts'

/**
 * The one place that decides which money a Panel role may see (ADR-0042 D11, decision 4).
 * Owners see everything; managers see no money on Overview and Customers. To relax the
 * rule later, change only this file.
 */
export function canSeeMoney(role: SessionRole): boolean {
  return role === 'owner'
}

/** Overview for managers: no money tile, no recent payments, no overdue-invoice tasks. */
export function redactOverview(role: SessionRole, overview: Overview) {
  if (canSeeMoney(role)) return overview
  return {
    ...overview,
    money: null,
    recentPayments: [],
    needsAttention: overview.needsAttention.filter((task) => task.kind !== 'invoice_overdue'),
  }
}

/** Customer history row for managers: the invoice number and status stay, its amounts are hidden (ADR-0042 B1). */
export function redactCustomerJob(role: SessionRole, job: CustomerJob): CustomerJob {
  if (canSeeMoney(role) || !job.invoice) return job
  return { ...job, invoice: { ...job.invoice, totalCents: null, owedCents: null } }
}

/** Customer list row or detail for managers: lifetime spend and balances are hidden (ADR-0042 D11, B2). */
export function redactCustomer<T extends CustomerSummary | CustomerDetail>(role: SessionRole, customer: T): T {
  return canSeeMoney(role) ? customer : { ...customer, spentCents: null, owedCents: null, overdueCents: null }
}
