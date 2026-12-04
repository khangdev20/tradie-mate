'use client'

import { useEffect, useRef } from 'react'
import { Button } from '@tradiemate/ui'

/**
 * "Load more" for cursor lists (ADR-0039, ADR-0042 D14, ADR-0045).
 * - "Showing N of T …" only when T comes from the API.
 * - Otherwise "Showing N so far" while a next page exists; never imply the list is complete.
 * Announces via role="status". Focus stays on the button; when the last page arrives and the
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
  /** Total available behind the pages, when a count is known from the API. */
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

  const unit = loaded === 1 ? singular : noun
  const totalUnit = total === 1 ? singular : noun
  let countText: string
  if (total != null) {
    countText = `Showing ${loaded} of ${total} ${totalUnit}.`
  } else if (hasMore) {
    countText = `Showing ${loaded} so far.`
  } else {
    countText = `Showing ${loaded} ${unit}.`
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-tm-os-muted">
      <p ref={statusRef} role="status" tabIndex={-1}>
        {countText}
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
