import { notFound } from 'next/navigation'

/**
 * Customer-tracking sample screen removed from the Panel (ADR-0042 Phase D).
 * Do not wire this route to POST /public/track (website analytics beacon).
 */
export default function TrackPage() {
  notFound()
}
