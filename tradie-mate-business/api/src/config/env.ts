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
  PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  BUSINESS_DATABASE_URL: z.string().url().regex(/^postgres(?:ql)?:\/\//),
  BUSINESS_PLATFORM_SUFFIX: z.string().toLowerCase().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/).default('tradiemate.site'),
  BUSINESS_TRUSTED_PROXIES: z.string().default('').transform((value) => value.split(',').map((entry) => entry.trim()).filter(Boolean)),
  STOREFRONT_RATE_SECRET: z.string().min(32),
  BUSINESS_REDIS_URL: redisUrl,
  CORE_API_URL: httpUrl,
  OUTBOX_WEBHOOK_SECRET: z.string().min(32),
  INTERNAL_SERVICE_TOKEN: z.string().min(32),
  R2_ACCOUNT_ID: z.string().trim().min(1),
  R2_ACCESS_KEY_ID: z.string().trim().min(1),
  R2_SECRET_ACCESS_KEY: z.string().trim().min(1),
  R2_BUCKET: z.string().trim().min(1),
  PANEL_URL: httpUrl,
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
