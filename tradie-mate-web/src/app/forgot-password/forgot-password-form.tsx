'use client'

import { Button, ButtonLink, DashInput, Icon } from '@tradiemate/ui'
import { useEffect, useState, type FormEvent } from 'react'

const RESEND_SECONDS = 30

export function ForgotPasswordForm({ coreApiUrl }: { coreApiUrl: string }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [remaining, setRemaining] = useState(0)

  useEffect(() => {
    if (!sent || resendAt <= 0) return
    const tick = () => setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [sent, resendAt])

  async function send(target: string) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`${coreApiUrl}/auth/email/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'))
        setError(seconds > 0
          ? `Too many reset requests. Try again in ${Math.ceil(seconds / 60)} minutes.`
          : 'Too many reset requests. Try again later.')
        return
      }
      if (response.status >= 500) {
        setError('Password reset is temporarily unavailable. Try again shortly.')
        return
      }
      if (!response.ok) {
        setError('Couldn’t send a reset link. Check the email and try again.')
        return
      }
      setSent(true)
      setResendAt(Date.now() + RESEND_SECONDS * 1000)
    } catch {
      setError('Couldn’t reach TradieMate. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!trimmed) {
      setError('Enter the email for your TradieMate account.')
      return
    }
    void send(trimmed)
  }

  if (sent) {
    return (
      <div className="mt-8">
        <h1 className="text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">Check your inbox</h1>
        <p className="mt-2 text-base leading-[23px] text-tm-muted">
          If an account exists for {email.trim()}, we sent a reset link. It lasts 30 minutes and works once. Check spam if it isn’t there.
        </p>
        {error ? (
          <p role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text">
            <Icon name="alert" size={18} className="mt-px shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
        <Button
          type="button"
          size="sm"
          fullWidth
          className="mt-8"
          loading={busy}
          disabled={busy || remaining > 0}
          onClick={() => void send(email.trim())}
        >
          {remaining > 0 ? `Resend in ${remaining}s` : 'Send again'}
        </Button>
        <ButtonLink href="/sign-in" variant="text" size="sm" fullWidth className="mt-3 min-h-11">
          Back to sign in
        </ButtonLink>
      </div>
    )
  }

  return (
    <form method="post" onSubmit={submit} aria-busy={busy} className="mt-8 flex flex-col gap-4">
      <h1 className="text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">Forgot it? No worries.</h1>
      <p className="text-base leading-[23px] text-tm-muted">
        Enter the email on your account and we’ll send a link to choose a new password.
      </p>
      <DashInput
        label="Email"
        size="sm"
        name="email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(event) => {
          setEmail(event.target.value)
          setError('')
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'forgot-error' : undefined}
      />
      {error ? (
        <p id="forgot-error" role="alert" className="flex items-start gap-2.5 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text">
          <Icon name="alert" size={18} className="mt-px shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      <Button type="submit" size="sm" fullWidth loading={busy} disabled={busy}>
        {busy ? 'Sending…' : 'Send reset link'}
      </Button>
      <ButtonLink href="/sign-in" variant="text" size="sm" className="min-h-11 self-start px-0">
        Back to sign in
      </ButtonLink>
    </form>
  )
}
