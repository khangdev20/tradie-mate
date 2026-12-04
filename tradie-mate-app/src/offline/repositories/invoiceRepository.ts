// WatermelonDB is disabled for login testing due to RN 0.85 incompatibility.
// Offline writes are a no-op. Amount calculations still work.
// Restore the original implementation after upgrading WatermelonDB (see Git history).
import { calculateGST } from '../../utils/gst'

export interface OfflineLineItem {
  description: string
  qty: number
  unitPriceCents: number
  unit?: string
  discountCents?: number
  discountPercent?: number
}

export interface InvoiceTotals {
  subtotalCents: number
  gstCents: number
  totalCents: number
  gstRegistered: boolean
}

export function calculateInvoiceTotals(
  items: OfflineLineItem[],
  options: { gstRegistered?: boolean } = {},
): InvoiceTotals {
  const gstRegistered = options.gstRegistered !== false
  const subtotalCents = items.reduce((sum, item) => {
    if (!Number.isInteger(item.qty) || !Number.isInteger(item.unitPriceCents)) {
      throw new Error('qty and unitPriceCents must be integers (cents)')
    }
    const gross = item.unitPriceCents * item.qty
    let discount = 0
    if (item.discountCents !== undefined && item.discountPercent !== undefined) {
      throw new Error('Cannot combine discountCents and discountPercent')
    }
    if (item.discountCents !== undefined) {
      if (!Number.isInteger(item.discountCents) || item.discountCents < 0) {
        throw new Error('discountCents must be a non-negative integer')
      }
      discount = item.discountCents
    } else if (item.discountPercent !== undefined) {
      if (item.discountPercent < 0 || item.discountPercent > 100) {
        throw new Error('discountPercent must be between 0 and 100')
      }
      discount = Math.round((gross * item.discountPercent) / 100)
    }
    if (discount > gross) {
      throw new Error('discount cannot exceed the line total')
    }
    return sum + (gross - discount)
  }, 0)

  const { gst, total } = calculateGST(subtotalCents, gstRegistered)
  return { subtotalCents, gstCents: gst, totalCents: total, gstRegistered }
}

export async function saveOfflineInvoice(params: {
  jobId: string
  customerId?: string | null
  invoiceNumber?: string | null
  items: OfflineLineItem[]
  gstRegistered?: boolean
}): Promise<{ localId: string } & InvoiceTotals> {
  // Offline storage is disabled. Return the calculated result without saving it locally.
  const totals = calculateInvoiceTotals(params.items, { gstRegistered: params.gstRegistered })
  return { localId: params.jobId, ...totals }
}

export async function saveOfflineSignature(
  _invoiceId: string,
  _signatureData: string,
): Promise<void> {
  // No-op while offline storage is disabled.
}
