import type { Metadata } from 'next'
import { signInConfig } from '../sign-in/config'
import { ResetPasswordForm } from './reset-password-form'

export const metadata: Metadata = { title: 'Reset password | TradieMate', robots: { index: false } }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>
}) {
  const params = await searchParams
  const config = signInConfig()
  const token = typeof params.token === 'string' && params.token.trim() ? params.token.trim() : null

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-tm-canvas px-6 py-12 text-tm-ink">
      <div className="w-full max-w-[400px]">
        <div className="flex items-center gap-2.5">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden className="shrink-0">
            <rect width="34" height="34" rx="10" fill="#2E6B45" />
            <rect x="5" y="12" width="24" height="10" rx="3" fill="none" stroke="#fff" strokeWidth="1.7" />
            <rect x="12.5" y="14.5" width="9" height="5" rx="2.5" fill="none" stroke="#fff" strokeWidth="1.4" />
            <circle cx="17" cy="17" r="1.7" fill="#fff" />
            <path d="M8.5 12v2.2M25.5 12v2.2M8.5 22v-2.2M25.5 22v-2.2" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span className="text-lg font-semibold tracking-[-0.3px]">TradieMate</span>
        </div>

        {config ? (
          <ResetPasswordForm coreApiUrl={config.coreApiUrl} token={token} />
        ) : (
          <p className="mt-8 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text" role="alert">
            Password reset is temporarily unavailable. Try again later.
          </p>
        )}
      </div>
    </div>
  )
}
