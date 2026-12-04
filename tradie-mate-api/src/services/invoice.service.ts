import { AppError } from '../utils/errors'
import { GSTService } from './gst.service'

export interface InvoiceItemInput {
  description: string
  quantity: number
  unitPriceCents: number
  unit?: string
  discountCents?: number
  discountPercent?: number
}

export interface CalculateInvoiceOptions {
  /** When false, gstCents is 0 and total equals subtotal. Defaults to true for back-compat. */
  gstRegistered?: boolean
}

export function formatInvoiceNumber(sequence: number, prefix = 'INV'): string {
  return `${prefix}-${String(sequence).padStart(4, '0')}`
}

/** Line totals, subtotal and GST — integer cents throughout. Single source of truth for online + sync. */
export function calculateInvoiceTotals(
  items: InvoiceItemInput[],
  options: CalculateInvoiceOptions = {},
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Job ID and invoice items are required.', 422, 'VALIDATION_ERROR')
  }

  const gstRegistered = options.gstRegistered !== false
  let subtotalCents = 0
  const lines = items.map((item, idx) => {
    if (!item.description?.trim()) {
      throw new AppError(`Item ${idx + 1} needs a description.`, 422, 'VALIDATION_ERROR')
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new AppError(`Item ${idx + 1} quantity must be greater than zero.`, 422, 'VALIDATION_ERROR')
    }
    if (!Number.isInteger(item.unitPriceCents) || item.unitPriceCents < 0) {
      throw new AppError(`Item ${idx + 1} price must be a whole number of cents.`, 422, 'VALIDATION_ERROR')
    }

    const grossCents = Math.round(item.quantity * item.unitPriceCents)
    let discountCents = 0
    if (item.discountCents !== undefined && item.discountPercent !== undefined) {
      throw new AppError(
        `Item ${idx + 1} cannot combine discountCents and discountPercent.`,
        422,
        'VALIDATION_ERROR',
      )
    }
    if (item.discountCents !== undefined) {
      if (!Number.isInteger(item.discountCents) || item.discountCents < 0) {
        throw new AppError(`Item ${idx + 1} discountCents must be a non-negative integer.`, 422, 'VALIDATION_ERROR')
      }
      discountCents = item.discountCents
    } else if (item.discountPercent !== undefined) {
      if (!Number.isFinite(item.discountPercent) || item.discountPercent < 0 || item.discountPercent > 100) {
        throw new AppError(`Item ${idx + 1} discountPercent must be between 0 and 100.`, 422, 'VALIDATION_ERROR')
      }
      discountCents = Math.round((grossCents * item.discountPercent) / 100)
    }
    if (discountCents > grossCents) {
      throw new AppError(`Item ${idx + 1} discount cannot exceed the line total.`, 422, 'VALIDATION_ERROR')
    }

    const lineTotalCents = grossCents - discountCents
    subtotalCents += lineTotalCents
    return {
      description: item.description.trim(),
      qty: item.quantity.toString(),
      unitPriceCents: item.unitPriceCents,
      lineTotalCents,
      unit: item.unit ?? 'item',
      sortOrder: idx,
    }
  })

  const gst = GSTService.calculateFromSubtotal(subtotalCents, gstRegistered)
  return {
    lines,
    subtotalCents,
    gstCents: gst.gst,
    totalCents: gst.total,
    gstRegistered,
  }
}
