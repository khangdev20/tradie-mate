/**
 * CRITICAL: All money in integer cents — never float.
 * AU GST is 10% when the issuer is GST-registered at calculation time.
 * Delegates to @tradiemate/domain so Core and mobile share one formula (ADR-0044).
 */
import { calculateFromSubtotal, calculateFromTotal } from '@tradiemate/domain'

export class GSTService {
  static calculateFromSubtotal(subtotalCents: number, gstRegistered = true) {
    return calculateFromSubtotal(subtotalCents, gstRegistered)
  }

  static calculateFromTotal(totalCents: number, gstRegistered = true) {
    return calculateFromTotal(totalCents, gstRegistered)
  }

  static toAUD(cents: number): string {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
    }).format(cents / 100)
  }
}
