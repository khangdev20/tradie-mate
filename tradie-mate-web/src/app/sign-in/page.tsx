import type { Metadata } from 'next'
import { panelDestination, signInConfig } from './config'
import { SignInForm } from './sign-in-form'
import styles from './sign-in.module.css'

export const metadata: Metadata = { title: 'Sign in | TradieMate Business', robots: { index: false } }

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ return_to?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams
  const config = signInConfig()
  const afterSignIn = config ? new URL('/sign-in/complete', config.webOrigin) : null
  const errorReturn = config ? new URL('/sign-in', config.webOrigin) : null
  if (config && afterSignIn && errorReturn) {
    const destination = panelDestination(params.return_to, config.panelOrigin)
    afterSignIn.searchParams.set('return_to', destination)
    errorReturn.searchParams.set('return_to', destination)
    errorReturn.searchParams.set('error', 'provider')
  }

  return (
    <main className={styles.main}>
      <section className={styles.card} aria-labelledby="sign-in-title">
        <p className={styles.brand}>TradieMate Business</p>
        <h1 id="sign-in-title">Sign in</h1>
        <p className={styles.intro}>Use the same account you use in the TradieMate app.</p>
        {config && afterSignIn && errorReturn ? (
          <SignInForm coreAuthUrl={config.coreAuthUrl} callbackUrl={afterSignIn.href} errorUrl={errorReturn.href}
            providerFailed={params.error !== undefined} />
        ) : <p className={styles.error} role="alert">Sign-in is temporarily unavailable. Try again later.</p>}
      </section>
    </main>
  )
}
