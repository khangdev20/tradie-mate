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
