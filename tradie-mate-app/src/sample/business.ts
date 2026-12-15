/**
 * Dev-only sample values for the business screens (Expenses, Payout setup, Customers) where the
 * board shows something no Core endpoint returns yet (ADR-0057). Each getter goes through
 * `devSample`, so release builds get `undefined` and the screen hides that element.
 * Delete an entry here once its endpoint exists.
 */
import { devSample } from './devSample'

export type SetupStatus = 'Done' | 'To do'

/**
 * Payout setup: Stripe Connect identity and bank status. The app has no endpoint that reads the
 * Connect account, so the status words are samples (board: PayoutSetup.dc.html).
 */
export const samplePayoutIdentityStatus = () => devSample<SetupStatus>('Done')
export const samplePayoutBankStatus = () => devSample<SetupStatus>('To do')

/**
 * Customers: "N on the app". `GET /customers` has no real app-link flag yet (the API's own
 * `on_app` filter is marked a placeholder), so the count in the summary is a sample.
 */
export const sampleCustomersOnApp = () => devSample(12)
