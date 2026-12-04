import { nonLoopbackTestUrls } from '@tradiemate/contracts/test-env'

// Test database guard (ADR-0042 B0): refuse to run any test against a non-loopback database or Redis.
if (process.env.NODE_ENV !== 'test') throw new Error('Tests must run with NODE_ENV=test')
const offending = nonLoopbackTestUrls(process.env)
if (offending.length > 0) {
  throw new Error(`Test database guard: ${offending.join(', ')} must point at localhost, 127.0.0.1 or ::1`)
}
