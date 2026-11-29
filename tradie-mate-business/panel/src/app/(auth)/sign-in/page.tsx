import { redirect } from 'next/navigation'
import { env } from '../../../config/env'

/**
 * The panel delegates sign-in to core's Better Auth (ADR-0009 / spec).
 * After sign-in, core redirects users to /sites in the panel. The panel stores no token.
 * The browser sends the Better Auth cookie to the business API.
 */
export default function SignInPage() {
  const panelCallback = `${env.PANEL_URL ?? ''}/sites`
  const target = `${env.CORE_AUTH_URL}/sign-in?redirect=${encodeURIComponent(panelCallback)}`
  redirect(target)
}
