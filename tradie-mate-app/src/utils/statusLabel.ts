/** API status enums in words, e.g. IN_PROGRESS → "In progress". */
export function statusLabel(status: string): string {
  const words = status.replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
