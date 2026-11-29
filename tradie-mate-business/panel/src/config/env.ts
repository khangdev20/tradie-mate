import { z } from 'zod'

const httpUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^https:\/\// : /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected HTTPS or a local development URL',
)

const envSchema = z.object({
  CORE_AUTH_URL: httpUrl,
  NEXT_PUBLIC_BUSINESS_API_URL: httpUrl,
  // URL công khai của panel (dùng để core gửi người dùng quay lại sau signin).
  PANEL_URL: httpUrl.optional(),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
