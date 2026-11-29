// WatermelonDB tạm tắt để chạy test login (chưa hợp RN 0.85).
// Lưu offline là no-op; tính toán tiền vẫn chạy bình thường.
// Khi nâng cấp WatermelonDB xong, khôi phục bản gốc (xem git history).
import { calculateGST } from '../../utils/gst'

export interface OfflineLineItem {
  description: string
  qty: number
  unitPriceCents: number
  unit?: string
}

export interface InvoiceTotals {
  subtotalCents: number
  gstCents: number
  totalCents: number
}

export function calculateInvoiceTotals(items: OfflineLineItem[]): InvoiceTotals {
  const subtotalCents = items.reduce((sum, item) => {
    if (!Number.isInteger(item.qty) || !Number.isInteger(item.unitPriceCents)) {
      throw new Error('qty and unitPriceCents must be integers (cents)')
    }
    return sum + item.unitPriceCents * item.qty
  }, 0)

  const { gst, total } = calculateGST(subtotalCents)
  return { subtotalCents, gstCents: gst, totalCents: total }
}

export async function saveOfflineInvoice(params: {
  jobId?: string | null
  customerId?: string | null
  invoiceNumber?: string | null
  items: OfflineLineItem[]
}): Promise<{ localId: string } & InvoiceTotals> {
  // Offline storage tắt — chỉ trả về tính toán, không lưu local.
  const totals = calculateInvoiceTotals(params.items)
  return { localId: `tmp-${Date.now()}`, ...totals }
}

export async function saveOfflineSignature(
  _invoiceId: string,
  _signatureData: string,
): Promise<void> {
  // Offline storage tắt — không làm gì.
}
