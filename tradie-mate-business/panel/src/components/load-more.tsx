'use client'

import { useEffect, useRef } from 'react'
import { Button } from '@tradiemate/ui'

/**
 * "Load more" for cursor lists (ADR-0039, ADR-0042 D14). Says how many rows are loaded and
 * announces the new total. Focus stays on the button; when the last page arrives and the
 * button goes away, focus moves to the count so it is not lost.
 */
export function LoadMore({
  loaded,
  noun,
  singular = noun.replace(/s$/, ''),
  total,
  hasMore,
  loading,
  onLoadMore,
}: {
  loaded: number
  /** Plural noun, e.g. "customers". */
  noun: string
  /** Singular noun; defaults to `noun` without its final "s". */
  singular?: string
  /** Total available behind the pages, when a count is known; renders "25 of 41". */
  total?: number
  hasMore: boolean
  loading: boolean
  onLoadMore: () => void
}) {
  const statusRef = useRef<HTMLParagraphElement>(null)
  const requested = useRef(false)

  useEffect(() => {
    if (requested.current && !loading && !hasMore) {
      requested.current = false
      statusRef.current?.focus()
    }
  }, [loading, hasMore])

  const countText = total == null
    ? `Showing ${loaded} loaded ${loaded === 1 ? singular : noun}`
    : `Showing ${loaded} of ${total} ${total === 1 ? singular : noun}`

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-tm-os-muted">
      <p ref={statusRef} role="status" tabIndex={-1}>
        {countText}{hasMore ? '. More to load.' : '.'}
      </p>
      {hasMore ? (
        <Button
          size="sm"
          variant="secondary"
          disabled={loading}
          onClick={() => { requested.current = true; onLoadMore() }}
        >
          {loading ? 'Loading…' : `Load more ${noun}`}
        </Button>
      ) : null}
    </div>
  )
}
