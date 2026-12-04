import { z } from 'zod'
import { config as loadDotenv } from 'dotenv'
import { loadServiceEnv } from '@tradiemate/contracts/test-env'

// Under NODE_ENV=test: never read .env, and exit unless every database/Redis URL is loopback (ADR-0042 B0).
loadServiceEnv(() => loadDotenv())

const httpUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^https:\/\// : /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected HTTPS or a local development URL',
)

const redisUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^rediss:\/\// : /^rediss:\/\/|^redis:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected TLS Redis or a local development URL',
)

const envSchema = z.object({
  BUSINESS_DATABASE_URL: z.string().url().regex(/^postgres(?:ql)?:\/\//),
  BUSINESS_REDIS_URL: redisUrl,
  CORE_API_URL: httpUrl,
  INTERNAL_SERVICE_TOKEN: z.string().min(32),
  R2_ACCOUNT_ID: z.string().trim().min(1),
  R2_ACCESS_KEY_ID: z.string().trim().min(1),
  R2_SECRET_ACCESS_KEY: z.string().trim().min(1),
  R2_BUCKET: z.string().trim().min(1),
  SITE_BASE_DOMAIN: z.string().max(253).regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i,
  ),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
