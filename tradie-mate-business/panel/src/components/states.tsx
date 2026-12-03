'use client'

import type { ReactNode } from 'react'

/**
 * Shared async-state components for wired screens. They reuse the Panel's existing
 * tokens/classes so wiring introduces no new visual language. The "Sample data" tag
 * lives here (Panel-owned); packages/ui is not edited.
 */

export function LoadingState({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="panel-msg">
      <span className="sr-only">{label}…</span>
      <div className="flex flex-col gap-3" aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-4 rounded bg-[var(--border)] motion-safe:animate-pulse" style={{ width: `${88 - i * 12}%` }} />
        ))}
      </div>
    </div>
  )
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="panel-msg" role="status">
      <p className="panel-h1" style={{ fontSize: 16 }}>{title}</p>
      {message ? <p className="panel-sub" style={{ margin: '4px 0 0' }}>{message}</p> : null}
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel-msg panel-msg-error" role="alert">
      <p style={{ margin: 0 }}>{message}</p>
      {onRetry ? (
        <button type="button" className="panel-btn panel-btn-secondary" style={{ marginTop: 12 }} onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function ForbiddenState({ message = 'Only the owner can see this.' }: { message?: string }) {
  return (
    <div className="panel-msg" role="alert">
      <p style={{ margin: 0 }}>{message}</p>
    </div>
  )
}

export function PlanMissingState({ plan, message }: { plan: 'website' | 'insights'; message?: string }) {
  return (
    <div className="panel-msg" role="status">
      <p className="panel-h1" style={{ fontSize: 16 }}>This needs the {plan} add-on</p>
      <p className="panel-sub" style={{ margin: '4px 0 0' }}>
        {message ?? `Upgrade to unlock ${plan} for your business.`}
      </p>
      <a className="panel-btn panel-btn-secondary panel-auth-link" style={{ marginTop: 12 }} href="/dashboard/plan">
        View plans
      </a>
    </div>
  )
}

export function StaleBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="panel-msg" role="status" style={{ marginBottom: 12 }}>
      <p style={{ margin: 0 }}>You’re offline. Showing the last loaded data, which may be out of date.</p>
      {onRetry ? (
        <button type="button" className="panel-btn panel-btn-secondary" style={{ marginTop: 12 }} onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  )
}

/** Visible marker for screens that still read sample data (no approved route). */
export function SampleDataTag({ label = 'Sample data' }: { label?: string }) {
  return (
    <span className="panel-badge panel-badge-draft" title="This screen shows sample data, not live figures.">
      {label}
    </span>
  )
}