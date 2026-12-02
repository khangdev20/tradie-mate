'use client'

import { Button, DashInput, Icon, Segmented } from '@tradiemate/ui'
import Image from 'next/image'
import { useEffect, useRef, useState, type FormEvent } from 'react'

type SocialProvider = 'google' | 'apple'
const providerOrigins: Record<SocialProvider, string> = {
  google: 'https://accounts.google.com',
  apple: 'https://appleid.apple.com',
}

function australianMobile(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, '')
  const number = compact.startsWith('04') ? `+61${compact.slice(1)}` : compact
  return /^\+614\d{8}$/.test(number) ? number : null
}

export function SignInForm({ coreAuthUrl, callbackUrl, errorUrl, providerFailed }: {
  coreAuthUrl: string; callbackUrl: string; errorUrl: string; providerFailed: boolean
}) {
  const [method, setMethod] = useState<'phone' | 'email'>('phone')
  const [phone, setPhone] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(providerFailed ? 'Sign-in with your provider didn’t finish. Try again or choose another method.' : '')
  const codeField = useRef<HTMLInputElement>(null)
  const phoneField = useRef<HTMLInputElement>(null)
  const focusPhone = useRef(false)

  useEffect(() => {
    if (sentTo && !busy) codeField.current?.focus()
    if (!sentTo && focusPhone.current) {
      focusPhone.current = false
      phoneField.current?.focus()
    }
  }, [sentTo, busy])

  async function post(path: string, data: object, fallback: string) {
    let response: Response
    try {
      response = await fetch(coreAuthUrl + path, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw new Error('Couldn’t reach TradieMate. Check your connection and try again.')
    }
    if (response.status === 429) {
      const seconds = Number(response.headers.get('retry-after'))
      throw new Error(seconds > 0 ? `Too many attempts. Try again in ${Math.ceil(seconds)} seconds.` : 'Too many attempts. Wait a moment and try again.')
    }
    if (response.status >= 500) throw new Error('Sign-in is temporarily unavailable. Try again shortly.')
    if (!response.ok) throw new Error(fallback)
    return response
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Sign-in didn’t finish. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function sendCode(number: string | null) {
    await run(async () => {
      if (!number) throw new Error('Enter an Australian mobile number, such as 0412 345 678.')
      await post('/phone-number/send-otp', { phoneNumber: number }, 'Couldn’t send a code. Check your number and try again.')
      setSentTo(number)
      setStatus(`Code sent to ${number}.`)
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    if (method === 'phone' && !sentTo) {
      void sendCode(australianMobile(phone))
      return
    }
    void run(async () => {
      if (method === 'email') {
        await post('/sign-in/email', { email: values.get('email'), password: values.get('password') },
          'That email and password didn’t work. Check them and try again.')
      } else {
        await post('/phone-number/verify', { phoneNumber: sentTo, code: values.get('code') },
          'That code didn’t work. Check it or send a new code.')
      }
      window.location.replace(callbackUrl)
    })
  }

  function social(provider: SocialProvider) {
    void run(async () => {
      const response = await post('/sign-in/social', { provider, callbackURL: callbackUrl, errorCallbackURL: errorUrl, disableRedirect: true },
        'This sign-in method is unavailable. Try another method.')
      const data = await response.json().catch(() => null)
      const authorizationUrl = data?.data?.url ?? data?.url
      let destination: URL | undefined
      try {
        if (typeof authorizationUrl === 'string') destination = new URL(authorizationUrl)
      } catch { /* Treat malformed provider responses as unavailable. */ }
      if (!destination || destination.origin !== providerOrigins[provider] || destination.username || destination.password) {
        throw new Error('Couldn’t start provider sign-in. Try another method.')
      }
      window.location.assign(destination.href)
    })
  }

  function changeMethod(next: typeof method) {
    if (next === method) return
    setMethod(next)
    setSentTo(null)
    setStatus('')
    setError('')
  }

  const errorId = error ? 'sign-in-error' : undefined
  const primaryLabel = busy ? 'Please wait…' : method === 'phone' && !sentTo ? 'Send code' : 'Sign in'

  return (
    <>
      <Segmented
        label="Sign-in method"
        className="mt-7"
        options={[
          { value: 'phone', label: 'Mobile number' },
          { value: 'email', label: 'Email' },
        ]}
        value={method}
        onChange={busy ? undefined : changeMethod}
      />

      <form method="post" onSubmit={submit} aria-busy={busy} className="mt-6 flex flex-col gap-4">
        {method === 'email' ? (
          <>
            <DashInput
              label="Email"
              size="sm"
              name="email"
              type="email"
              autoComplete="username"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={errorId}
            />
            <DashInput
              label="Password"
              size="sm"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={errorId}
            />
            <a
              href="/forgot-password"
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-tm-cta underline-offset-4 hover:underline"
            >
              Forgot your password?
            </a>
          </>
        ) : sentTo ? (
          <DashInput
            label="Six-digit code"
            size="sm"
            name="code"
            ref={codeField}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
            className="tracking-[6px] text-base font-semibold"
            hint={`Enter the code sent to ${sentTo}.`}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
          />
        ) : (
          <DashInput
            label="Australian mobile number"
            size="sm"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            ref={phoneField}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0412 345 678"
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
          />
        )}

        {error ? (
          <p id="sign-in-error" role="alert" className="flex items-start gap-2.5 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text">
            <Icon name="alert" size={18} className="mt-px shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
        <p role="status" className="text-sm leading-5 text-tm-muted empty:hidden">{status}</p>

        <Button type="submit" size="sm" fullWidth loading={busy} disabled={busy}>
          {primaryLabel}
        </Button>

        {method === 'phone' && sentTo ? (
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
            <Button type="button" variant="text" size="sm" disabled={busy} onClick={() => void sendCode(sentTo)}>
              Send a new code
            </Button>
            <Button
              type="button"
              variant="text"
              size="sm"
              disabled={busy}
              onClick={() => {
                focusPhone.current = true
                setSentTo(null)
                setStatus('')
                setError('')
              }}
            >
              Change number
            </Button>
          </div>
        ) : null}
      </form>

      <div className="mt-7 flex items-center gap-4 text-sm text-tm-muted" aria-hidden>
        <i className="h-px flex-1 bg-tm-hairline" />
        or
        <i className="h-px flex-1 bg-tm-hairline" />
      </div>

      <div className="mt-5 flex flex-wrap gap-3" role="group" aria-label="Sign in with a provider">
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => social('apple')}
          className="min-w-[150px] flex-1 border-0 bg-black text-white hover:bg-black/90"
        >
          <Image src="/landing/logos/apple-logo.png" alt="" width={18} height={18} className="invert" />
          Apple
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => social('google')}
          className="min-w-[150px] flex-1 bg-tm-surface"
        >
          <Image src="/landing/logos/google-g.png" alt="" width={18} height={18} />
          Google
        </Button>
      </div>
    </>
  )
}
