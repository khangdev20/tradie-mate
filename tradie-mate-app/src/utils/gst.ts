// src/utils/gst.ts — CRITICAL: integer cents only. Keep aligned with packages/domain + Core GSTService.
export const GST_RATE = 10 // AU law — immutable

export function calculateGST(subtotalCents: number, gstRegistered = true) {
  if (!Number.isInteger(subtotalCents)) {
    throw new Error('subtotalCents must be integer — no floats')
  }
  if (!gstRegistered) {
    return { subtotal: subtotalCents, gst: 0, total: subtotalCents }
  }
  const gst = Math.round(subtotalCents * GST_RATE / 100)
  return { subtotal: subtotalCents, gst, total: subtotalCents + gst }
}

export function formatAUD(cents: number): string {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(cents / 100)
}

/** GST inside a GST-inclusive total. Display only ("guide only") — Core computes the stored value. */
export function estimateGstFromTotal(totalCents: number): number {
  return Math.round((totalCents * GST_RATE) / (100 + GST_RATE))
}

/** "45", "45.5", "$1,234.50" → 4550 cents; null when it is not a money amount. */
export function parseAmountToCents(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}
