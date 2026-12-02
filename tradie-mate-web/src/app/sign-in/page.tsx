import type { Metadata } from 'next'
import { panelDestination, signInConfig } from './config'
import { SignInForm } from './sign-in-form'

export const metadata: Metadata = { title: 'Sign in | TradieMate Business', robots: { index: false } }

function InvoiceSlip() {
  return (
    <div aria-hidden className="relative mt-auto w-[260px] self-end pt-14 rotate-[4deg]">
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" className="block h-2.5 w-full">
        <polygon points="0,0 21.1,10 42.1,0 63.2,10 84.2,0 105.3,10 126.3,0 147.4,10 168.4,0 189.5,10 210.5,0 231.6,10 252.6,0 273.7,10 294.7,0 315.8,10 336.8,0 357.9,10 378.9,0 400,10 400,10 0,10" fill="#FFFDF8" />
      </svg>
      <div className="bg-[#FFFDF8] px-[18px] pb-3 pt-3.5 text-tm-ink">
        <div className="flex justify-between text-[11px] font-semibold tracking-[1px] text-[#6B6962]">
          <span>INVOICE 1042</span>
          <span>TUE 2 DEC</span>
        </div>
        <div className="mt-2.5 flex items-baseline text-sm">
          <span>Hot water repair</span>
          <i className="mx-1.5 flex-1 -translate-y-0.5 border-b border-dotted border-tm-leader" />
          <span>$286.00</span>
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-tm-hairline-strong pt-2.5">
          <span className="text-[11px] font-semibold tracking-[1px] text-[#6B6962]">TOTAL INCL. GST</span>
          <span className="text-[17px] font-semibold">$286.00</span>
        </div>
      </div>
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" className="block h-2.5 w-full">
        <polygon points="0,10 21.1,0 42.1,10 63.2,0 84.2,10 105.3,0 126.3,10 147.4,0 168.4,10 189.5,0 210.5,10 231.6,0 252.6,10 273.7,0 294.7,10 315.8,0 336.8,10 357.9,0 378.9,10 400,0 400,0 0,0" fill="#FFFDF8" />
      </svg>
      <div className="absolute right-10 -bottom-[22px] -rotate-12 rounded-lg border-2 border-tm-cta bg-[#FFFDF8]/94 px-3 py-1 text-sm font-semibold tracking-[2px] text-tm-cta">
        PAID
      </div>
    </div>
  )
}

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
    <div className="flex min-h-svh flex-wrap bg-tm-canvas text-tm-ink">
      <aside className="relative flex min-w-0 flex-[5_1_480px] flex-col overflow-hidden bg-tm-forest px-6 py-14 text-[#F4F1E8] sm:px-12 lg:px-[72px]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.07)_1px,transparent_1px)] bg-size-[26px_26px]"
        />
        <div className="relative flex items-center gap-2.5">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden className="shrink-0">
            <rect width="34" height="34" rx="10" fill="#2E6B45" />
            <rect x="5" y="12" width="24" height="10" rx="3" fill="none" stroke="#fff" strokeWidth="1.7" />
            <rect x="12.5" y="14.5" width="9" height="5" rx="2.5" fill="none" stroke="#fff" strokeWidth="1.4" />
            <circle cx="17" cy="17" r="1.7" fill="#fff" />
            <path d="M8.5 12v2.2M25.5 12v2.2M8.5 22v-2.2M25.5 22v-2.2" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span className="text-lg font-semibold tracking-[-0.3px]">TradieMate Business</span>
        </div>
        <p className="relative mt-[72px] max-w-[480px] text-[clamp(36px,4vw,56px)] font-semibold leading-[1.05] tracking-[-2px]">
          Your website, your crew, your numbers.
        </p>
        <p className="relative mt-5 max-w-[380px] text-[17px] leading-[25px] text-[#A9C3B1]">
          Enquiries, quotes, schedule and payments in one place.
        </p>
        <InvoiceSlip />
      </aside>

      <main className="flex min-w-0 flex-[7_1_560px] flex-col items-center justify-center px-6 py-12" aria-labelledby="sign-in-title">
        <div className="w-full max-w-[400px]">
          <h1 id="sign-in-title" className="text-[32px] font-semibold leading-[38px] tracking-[-0.8px]">Sign in</h1>
          <p className="mt-2 text-base leading-[23px] text-tm-muted">Use the same account as the TradieMate app.</p>
          {config && afterSignIn && errorReturn ? (
            <SignInForm
              coreAuthUrl={config.coreAuthUrl}
              callbackUrl={afterSignIn.href}
              errorUrl={errorReturn.href}
              providerFailed={params.error !== undefined}
            />
          ) : (
            <p className="mt-6 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text" role="alert">
              Sign-in is temporarily unavailable. Try again later.
            </p>
          )}
          <p className="mt-8 border-t border-tm-hairline pt-5 text-sm leading-5 text-tm-muted">
            New to TradieMate? Create your account in the app first, then come back here.
          </p>
        </div>
      </main>
    </div>
  )
}
