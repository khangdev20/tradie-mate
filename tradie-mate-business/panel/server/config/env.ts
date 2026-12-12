import { config as loadDotenv } from 'dotenv'
import { loadServiceEnv } from '@tradiemate/contracts/test-env'
import { businessEnvSchema } from './schema'

// Under NODE_ENV=test: never read .env, and exit unless every database/Redis URL is loopback (ADR-0042 B0).
loadServiceEnv(() => loadDotenv())

const result = businessEnvSchema(process.env.NODE_ENV !== 'production').safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
