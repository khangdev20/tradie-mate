import { AppError } from './errors'

export type CreatedCursor = { createdAt: string; id: string }

export function encodeCreatedCursor(value: CreatedCursor): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
}

export function decodeCreatedCursor(raw: string | undefined): CreatedCursor | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as CreatedCursor
    if (!parsed?.createdAt || !parsed?.id) {
      throw new Error('incomplete')
    }
    return parsed
  } catch {
    throw new AppError('Invalid cursor.', 422, 'VALIDATION_ERROR')
  }
}

export function nextCreatedCursor<T extends { createdAt: Date | string; id: string }>(
  rows: T[],
  limit: number,
): string | null {
  if (rows.length < limit) return null
  const last = rows[rows.length - 1]
  const createdAt = last.createdAt instanceof Date ? last.createdAt.toISOString() : String(last.createdAt)
  return encodeCreatedCursor({ createdAt, id: last.id })
}
