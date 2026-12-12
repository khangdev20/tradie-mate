'use client'

import type { ReactNode } from 'react'
import { Button, ButtonLink, cn } from '@tradiemate/ui'

/**
 * Shared async-state components for wired screens. Same card chrome as OS
 * DashCard screens (and readable on comfortable panel-* routes). No new visual
 * language; packages/ui is not edited. The "Sample data" tag is Panel-owned.
 */

const cardClass =
  'rounded-tm-os-card border border-tm-os-line bg-tm-surface px-4 py-4 sm:px-[18px]'

function StateCard({
  children,
  role,
  className,
  busy,
  label,
}: {
  children: ReactNode
  role?: 'status' | 'alert'
  className?: string
  busy?: boolean
  label?: string
}) {
  return (
    <div
      role={role}
      aria-busy={busy || undefined}
      aria-label={label}
      className={cn(cardClass, className)}
    >
      {children}
    </div>
  )
}

export function LoadingState({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <StateCard role="status" busy label={label}>
      <span className="sr-only">{label}…</span>
      <div className="flex flex-col gap-3" aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={cn(
              'h-4 rounded-tm-os-control bg-tm-os-photo motion-safe:animate-pulse',
              i === 0 ? 'w-[88%]' : i === 1 ? 'w-[76%]' : i === 2 ? 'w-[64%]' : 'w-[52%]',
            )}
          />
        ))}
      </div>
    </StateCard>
  )
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <StateCard role="status">
      <p className="text-[15px] font-semibold tracking-[-0.2px] text-tm-ink">{title}</p>
      {message ? <p className="mt-1 text-[13px] leading-[19px] text-tm-os-muted">{message}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </StateCard>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <StateCard role="alert" className="border-tm-danger-text/40 bg-tm-danger-tint">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">{message}</p>
      {onRetry ? (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </StateCard>
  )
}

export function ForbiddenState({ message = 'Only the owner can see this.' }: { message?: string }) {
  return (
    <StateCard role="alert">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">{message}</p>
    </StateCard>
  )
}

export function PlanMissingState({ plan, message }: { plan: 'website' | 'insights'; message?: string }) {
  return (
    <StateCard role="status">
      <p className="text-[15px] font-semibold tracking-[-0.2px] text-tm-ink">This needs the {plan} add-on</p>
      <p className="mt-1 text-[13px] leading-[19px] text-tm-os-muted">
        {message ?? `Upgrade to unlock ${plan} for your business.`}
      </p>
      <ButtonLink href="/dashboard/plan" size="sm" variant="secondary" className="mt-3">
        View plans
      </ButtonLink>
    </StateCard>
  )
}

export function StaleBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <StateCard role="status" className="mb-3">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">
        You’re offline. Showing the last loaded data, which may be out of date.
      </p>
      {onRetry ? (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </StateCard>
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
