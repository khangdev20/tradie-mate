import { Platform } from 'react-native'
import type * as Terminal from '@stripe/stripe-terminal-react-native'
import api, { ApiError } from './apiService'

let nativeTerminal: typeof Terminal | undefined
try {
  nativeTerminal = require('@stripe/stripe-terminal-react-native')
} catch {
  nativeTerminal = undefined
}

export const terminalSdk = Platform.OS === 'web' ? undefined : nativeTerminal

export async function getConnectionToken(profileId: string) {
  const response = await api.post<unknown, { data: { secret: string } }>(
    '/payments/connection-token', {}, { headers: { 'X-Expected-Profile-Id': profileId } },
  )
  return response.data.secret
}

export async function readPaymentStatus(invoiceId: string, profileId?: string) {
  const response = await api.post<unknown, { data: { results: Array<{ invoiceId: string; status: string }> } }>(
    '/payments/reconcile', { invoiceIds: [invoiceId] }, { headers: { 'X-Expected-Profile-Id': profileId } },
  )
  return response.data.results.find(result => result.invoiceId === invoiceId)?.status
}

/** App-open sweep of open payments. Never throws, but a failure is logged, not swallowed. */
export async function reconcileOpenPayments(): Promise<void> {
  try {
    await api.post('/payments/reconcile', {})
  } catch (error) {
    console.warn('Payment reconcile on app open failed:', error)
  }
}

export async function collectTerminalPayment(
  terminal: ReturnType<typeof Terminal.useStripeTerminal>,
  invoiceId: string,
  profileId: string,
  onStatusChange: (status: string) => void,
): Promise<'paid' | 'pending'> {
  const headers = { 'X-Expected-Profile-Id': profileId }
  const ready = await terminal.initialize()
  if (ready.error) throw new Error(ready.error.message)
  if ((await terminal.getConnectionStatus()) === 'connected') {
    const disconnected = await terminal.disconnectReader()
    if (disconnected?.error) throw new Error(disconnected.error.message)
  }
  const cleared = await terminal.clearCachedCredentials()
  if (cleared.error) throw new Error(cleared.error.message)

  onStatusChange('Connecting to the card reader')
  const locations = await terminal.getLocations({ limit: 1 })
  if (locations.error) throw new Error(locations.error.message)
  const location = locations.locations?.[0]
  if (!location) throw new Error('Add a Terminal location to your connected account in Stripe.')
  const connected = await terminal.easyConnect({ discoveryMethod: 'tapToPay', locationId: location.id, simulated: __DEV__ })
  if (connected.error) throw new Error(connected.error.message)

  try {
    let intent
    try {
      const { data } = await api.post<unknown, { data: { clientSecret: string | null; paymentIntentId: string } }>(
        '/payments/tap-to-pay', { invoiceId }, { headers },
      )
      intent = data
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PAYMENT_CONFIRMATION_REQUIRED') {
        return (await readPaymentStatus(invoiceId, profileId).catch(() => undefined)) === 'PAID' ? 'paid' : 'pending'
      }
      throw error
    }
    if (!intent.clientSecret) throw new Error('Stripe did not return a payment session.')

    const retrieved = await terminal.retrievePaymentIntent(intent.clientSecret)
    if (retrieved.error || !retrieved.paymentIntent) throw new Error(retrieved.error?.message || 'Could not load the payment.')

    onStatusChange('Hold the card or phone near the reader')
    const collected = await terminal.collectPaymentMethod({ paymentIntent: retrieved.paymentIntent, skipTipping: true })
    if (collected.error || !collected.paymentIntent) throw new Error(collected.error?.message || 'Card was not collected.')

    onStatusChange('Confirming payment')
    try {
      const confirmed = await terminal.confirmPaymentIntent({ paymentIntent: collected.paymentIntent })
      if (confirmed.error) return 'pending'
      const result = await api.post<unknown, { data: { status: string } }>('/payments/confirm', {
        invoiceId, paymentIntentId: intent.paymentIntentId,
      }, { headers })
      return result.data.status === 'PAID' ? 'paid' : 'pending'
    } catch {
      return 'pending'
    }
  } finally {
    await terminal.disconnectReader().catch(() => undefined)
  }
}
