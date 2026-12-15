import type { StatusTone } from '@tradiemate/ui-native'

export type JobStatusDisplay = {
  label: string
  tone: StatusTone
  /** 'quiet' = coloured dot + muted words (board: Confirmed); 'strong' = coloured words. */
  emphasis: 'strong' | 'quiet'
}

/**
 * One place for how a job status looks, so the same status reads and colours the same on
 * Today, Jobs and Job detail (ADR-0057). Words and colours follow docs/design/Jobs.dc.html.
 */
export function jobStatusDisplay(status: string | null | undefined): JobStatusDisplay {
  switch ((status ?? '').toUpperCase()) {
    case 'UPCOMING':
    case 'PENDING':
      return { label: 'Confirmed', tone: 'positive', emphasis: 'quiet' }
    case 'DRAFT':
      return { label: 'Draft', tone: 'muted', emphasis: 'quiet' }
    case 'COMMUTING':
      return { label: 'On the way', tone: 'positive', emphasis: 'strong' }
    case 'ARRIVED':
      return { label: 'Arrived', tone: 'positive', emphasis: 'strong' }
    case 'IN_PROGRESS':
      return { label: 'In progress', tone: 'positive', emphasis: 'strong' }
    case 'COMPLETED':
      return { label: 'Done', tone: 'muted', emphasis: 'quiet' }
    case 'INVOICED':
      return { label: 'Invoiced', tone: 'muted', emphasis: 'quiet' }
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'danger', emphasis: 'strong' }
    default: {
      const words = (status ?? '').replace(/_/g, ' ').toLowerCase()
      return { label: words.charAt(0).toUpperCase() + words.slice(1), tone: 'muted', emphasis: 'quiet' }
    }
  }
}
