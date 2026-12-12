import { redirect } from 'next/navigation'
import { env } from '../../../config/env'
import { webAppUrl } from '../../../config/web-url'

export default function SignInPage() {
  const target = new URL('/sign-in', webAppUrl)
  target.searchParams.set('return_to', new URL('/sites', env.PANEL_URL ?? 'http://localhost:4200').href)
  redirect(target.href)
}
