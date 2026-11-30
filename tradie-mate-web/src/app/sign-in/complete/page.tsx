import { redirect } from 'next/navigation'
import { panelDestination, signInConfig } from '../config'

export default async function CompleteSignIn({ searchParams }: {
  searchParams: Promise<{ return_to?: string | string[] }>;
}) {
  const config = signInConfig()
  if (!config) redirect('/sign-in')
  const { return_to: returnTo } = await searchParams
  redirect(panelDestination(returnTo, config.panelOrigin))
}
