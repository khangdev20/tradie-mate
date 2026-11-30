'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import styles from './sign-in.module.css'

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

  return (
    <>
      <div className={styles.methods} role="group" aria-label="Sign-in method">
        <button type="button" aria-pressed={method === 'phone'} onClick={() => changeMethod('phone')} disabled={busy}>Mobile number</button>
        <button type="button" aria-pressed={method === 'email'} onClick={() => changeMethod('email')} disabled={busy}>Email</button>
      </div>
      <form method="post" onSubmit={submit} aria-busy={busy} className={styles.form}>
        {method === 'email' ? (
          <>
            <label htmlFor="sign-in-email">Email</label>
            <input id="sign-in-email" name="email" type="email" autoComplete="username" required
              aria-describedby={error ? 'sign-in-error' : undefined} />
            <label htmlFor="sign-in-password">Password</label>
            <input id="sign-in-password" name="password" type="password" autoComplete="current-password" required
              aria-describedby={error ? 'sign-in-error' : undefined} />
          </>
        ) : sentTo ? (
          <>
            <label htmlFor="sign-in-code">Six-digit code</label>
            <input id="sign-in-code" name="code" ref={codeField} inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} required aria-describedby={error ? 'sign-in-error' : 'code-help'} />
            <p id="code-help" className={styles.hint}>Enter the code sent to {sentTo}.</p>
          </>
        ) : (
          <>
            <label htmlFor="sign-in-phone">Australian mobile number</label>
            <input id="sign-in-phone" name="phone" type="tel" autoComplete="tel" required ref={phoneField}
              value={phone} onChange={(event) => setPhone(event.target.value)} aria-describedby={error ? 'sign-in-error' : undefined} />
          </>
        )}
        {error && <p className={styles.error} id="sign-in-error" role="alert">{error}</p>}
        <p className={styles.status} role="status">{status}</p>
        <button type="submit" className={styles.primary} disabled={busy}>{busy ? 'Please wait…' : method === 'phone' && !sentTo ? 'Send code' : 'Sign in'}</button>
        {method === 'phone' && sentTo && (
          <div className={styles.methods}>
            <button type="button" onClick={() => void sendCode(sentTo)} disabled={busy}>Send a new code</button>
            <button type="button" disabled={busy} onClick={() => {
              focusPhone.current = true
              setSentTo(null)
              setStatus('')
              setError('')
            }}>Change number</button>
          </div>
        )}
      </form>
      <div className={styles.social} role="group" aria-label="Sign in with a provider">
        <button type="button" onClick={() => social('google')} disabled={busy}>Continue with Google</button>
        <button type="button" onClick={() => social('apple')} disabled={busy}>Continue with Apple</button>
      </div>
    </>
  )
}
