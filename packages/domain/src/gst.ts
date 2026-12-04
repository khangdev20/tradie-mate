import type { Cents } from './money'

const GST_RATE = 10

export function calculateFromSubtotal(subtotalCents: Cents, gstRegistered = true) {
  if (!gstRegistered) {
    return { subtotal: subtotalCents, gst: 0, total: subtotalCents }
  }
  const gst = Math.round((subtotalCents * GST_RATE) / 100)
  return { subtotal: subtotalCents, gst, total: subtotalCents + gst }
}

export function calculateFromTotal(totalCents: Cents, gstRegistered = true) {
  if (!gstRegistered) {
    return { subtotal: totalCents, gst: 0, total: totalCents }
  }
  const gst = Math.round((totalCents * GST_RATE) / (100 + GST_RATE))
  return { subtotal: totalCents - gst, gst, total: totalCents }
}
