import { z } from 'zod'

const httpUrl = z.string().url().regex(
  /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected HTTPS or a local development URL',
)

const envSchema = z.object({
  CORE_AUTH_URL: httpUrl,
  NEXT_PUBLIC_WEB_URL: httpUrl.optional(),
  // Public panel URL allowlisted by the official web sign-in.
  PANEL_URL: httpUrl.optional(),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  throw new Error(`Invalid Panel environment variables: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`)
}

export const env = result.data
