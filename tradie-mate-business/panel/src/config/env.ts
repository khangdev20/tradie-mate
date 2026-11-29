import { z } from 'zod'

const httpUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^https:\/\// : /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected HTTPS or a local development URL',
)

const envSchema = z.object({
  CORE_AUTH_URL: httpUrl,
  NEXT_PUBLIC_BUSINESS_API_URL: httpUrl,
  // Public panel URL where core redirects users after sign-in.
  PANEL_URL: httpUrl.optional(),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
