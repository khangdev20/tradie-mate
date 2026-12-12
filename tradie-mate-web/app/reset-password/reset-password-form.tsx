'use client'

import { Button, ButtonLink, DashInput, Icon } from '@tradiemate/ui'
import { useMemo, useState, type FormEvent } from 'react'
import { checkPassword, passwordRules, strengthLabel } from './password-rules'

export function ResetPasswordForm({ coreApiUrl, token }: { coreApiUrl: string; token: string | null }) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [expired, setExpired] = useState(!token)

  const failed = useMemo(() => checkPassword(password), [password])
  const met = password.length === 0 ? 0 : passwordRules.filter((rule) => !failed.includes(rule.id)).length
  const ready = Boolean(token) && failed.length === 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) {
      setExpired(true)
      return
    }
    if (failed.length > 0) {
      setError('Get all three ticks first.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`${coreApiUrl}/auth/email/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
        signal: AbortSignal.timeout(15_000),
      })
      const body = await response.json().catch(() => null)
      const code = body?.code ?? body?.error?.code
      if (response.status === 422 || code === 'WEAK_PASSWORD') {
        setError(body?.error ?? body?.message ?? 'Choose a stronger password.')
        return
      }
      if (response.status === 429 || code === 'RATE_LIMITED') {
        const seconds = Number(response.headers.get('retry-after'))
        setError(seconds > 0
          ? `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minutes.`
          : 'Too many attempts. Wait a moment and try again.')
        return
      }
      if (!response.ok || code === 'RESET_TOKEN_INVALID') {
        setExpired(true)
        return
      }
      setDone(true)
    } catch {
      setError('Couldn’t reach TradieMate. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (expired) {
    return (
      <div className="mt-8">
        <h1 className="text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">This link has run out</h1>
        <p className="mt-2 text-base leading-[23px] text-tm-muted">
          Reset links last 30 minutes and work once. Ask for a fresh one.
        </p>
        <ButtonLink href="/forgot-password" size="sm" fullWidth className="mt-8">
          Send a new link
        </ButtonLink>
        <ButtonLink href="/sign-in" variant="text" size="sm" fullWidth className="mt-3 min-h-11">
          Back to sign in
        </ButtonLink>
      </div>
    )
  }

  if (done) {
    return (
      <div className="mt-8 text-center">
        <div
          aria-hidden
          className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#E6F0E9] text-tm-cta"
        >
          <Icon name="check" size={28} />
        </div>
        <h1 tabIndex={-1} className="mt-6 text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">
          All level.
        </h1>
        <p className="mt-2 text-base leading-[23px] text-tm-muted">
          Your new password is set. Other phones and computers were signed out, just in case.
        </p>
        <ButtonLink href="/sign-in" size="sm" fullWidth className="mt-8">
          Sign in
        </ButtonLink>
      </div>
    )
  }

  return (
    <form method="post" onSubmit={submit} aria-busy={busy} className="mt-8 flex flex-col gap-4">
      <h1 className="text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">New password</h1>
      <p className="text-base leading-[23px] text-tm-muted">Choose a password you haven’t used here before.</p>

      <div className="relative">
        <DashInput
          label="New password"
          size="sm"
          name="password"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setError('')
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'reset-error' : 'password-strength'}
        />
        <button
          type="button"
          className="absolute right-2 top-8 min-h-11 min-w-14 rounded-xl px-2 text-sm font-medium text-tm-muted"
          onClick={() => setShow((value) => !value)}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>

      <div id="password-strength" className="rounded-2xl border border-tm-hairline bg-tm-surface px-4 py-3">
        <div
          role="meter"
          aria-label="Password strength"
          aria-valuemin={0}
          aria-valuemax={3}
          aria-valuenow={password ? met : 0}
          aria-valuetext={password ? `Password strength: ${strengthLabel(met).toLowerCase()}, ${met} of 3 rules met` : 'Password strength: empty'}
          className={`relative h-10 overflow-hidden rounded-full border ${met === 3 ? 'border-tm-cta bg-[#E6F0E9]' : 'border-tm-hairline bg-[#F1EFE8]'}`}
        >
          <span
            aria-hidden
            className={`absolute top-2 h-[21px] w-14 rounded-[11px] border bg-white transition-[left] duration-300 motion-reduce:transition-none ${met === 3 ? 'border-tm-cta' : 'border-[#6B6962]'}`}
            style={{ left: `calc(${[14, 26, 38, 50][met]}% - 28px)` }}
          />
        </div>
        <div className="mt-2.5 flex justify-between text-sm text-tm-muted">
          <span>Strength</span>
          <strong className="font-semibold text-tm-ink">{password ? strengthLabel(met) : 'Too short'}</strong>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {passwordRules.map((rule) => {
            const on = !failed.includes(rule.id) && password.length > 0
            return (
              <span
                key={rule.id}
                className={`rounded-full border px-2.5 py-1 text-[13px] ${on ? 'border-tm-cta bg-[#E6F0E9] text-tm-cta' : 'border-tm-hairline text-tm-muted'}`}
              >
                {rule.label}{on ? ', met' : ''}
              </span>
            )
          })}
        </div>
      </div>

      {error ? (
        <p id="reset-error" role="alert" className="flex items-start gap-2.5 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text">
          <Icon name="alert" size={18} className="mt-px shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}

      <Button type="submit" size="sm" fullWidth loading={busy} disabled={busy || !ready}>
        {busy ? 'Saving…' : 'Save password'}
      </Button>
    </form>
  )
}
