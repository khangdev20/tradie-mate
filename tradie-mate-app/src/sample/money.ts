/**
 * Dev-only sample values for the money and account boards (ADR-0057).
 *
 * Each value below is shown on a board but no Core endpoint returns it to the app yet.
 * `devSample()` makes them `undefined` in release builds, so the screens hide the element.
 * Delete an entry here once its endpoint exists.
 */
import { devSample } from './devSample'

/**
 * Account → Contact row. GET /auth/me returns only id and name, and GET /onboarding/status
 * has no phone or email.
 */
export const accountContactSample = devSample({
  phone: '+61 412 345 678',
  email: 'hello@yourbusiness.com.au',
})

/** Account → Business row. No app-facing endpoint returns the ABN. */
export const accountAbnSample = devSample('12 345 678 901')

/** Account → Customers row, "· N on the app". GET /customers has no app-install flag. */
export const customersOnAppSample = devSample(12)
