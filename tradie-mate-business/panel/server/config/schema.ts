import { z } from 'zod'

export function businessEnvSchema(local: boolean) {
  const httpUrl = z.string().url().regex(
    local ? /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/ : /^https:\/\//,
    'Expected HTTPS or a local development URL',
  )
  const redisUrl = z.string().url().regex(
    local ? /^rediss:\/\/|^redis:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/ : /^rediss:\/\//,
    'Expected TLS Redis or a local development URL',
  )

  return z.object({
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
}
