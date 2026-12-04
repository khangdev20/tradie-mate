import { z } from 'zod'
import { config as loadDotenv } from 'dotenv'
import { loadServiceEnv } from '@tradiemate/contracts/test-env'

// Under NODE_ENV=test: never read .env, and exit unless every database/Redis URL is loopback (ADR-0042 B0).
loadServiceEnv(() => loadDotenv())

if (process.env.NODE_ENV === 'test') {
  process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/tradiemate_test'
  process.env.DIRECT_DATABASE_URL ??= 'postgres://test:test@localhost:5432/tradiemate_test'
  process.env.JWT_SECRET ??= 'test-jwt-secret-at-least-32-characters'
  process.env.FIREBASE_PROJECT_ID ??= 'tradiemate-test'
  process.env.FIREBASE_CLIENT_EMAIL ??= 'firebase-admin@tradiemate-test.iam.gserviceaccount.com'
  process.env.FIREBASE_PRIVATE_KEY ??= '-----BEGIN PRIVATE KEY-----\\ntest\\n-----END PRIVATE KEY-----'
  process.env.STRIPE_SECRET_KEY ??= 'sk_test_tradiemate'
  process.env.STRIPE_WEBHOOK_SECRET ??= 'whsec_tradiemate'
  process.env.REDIS_URL ??= 'redis://localhost:6379'
  process.env.TWILIO_ACCOUNT_SID ??= 'AC00000000000000000000000000000000'
  process.env.TWILIO_AUTH_TOKEN ??= 'test-auth-token'
  process.env.TWILIO_FROM_NUMBER ??= '+61400000000'
  process.env.XERO_CLIENT_ID ??= 'test-xero-client-id'
  process.env.XERO_CLIENT_SECRET ??= 'test-xero-client-secret'
  process.env.ATO_ABN_API_GUID ??= 'test-ato-guid'
  process.env.OUTBOX_WEBHOOK_SECRET ??= 'test-outbox-secret-at-least-32-characters'
  process.env.API_KEY_PEPPER ??= 'test-api-key-pepper-at-least-32-characters'
  process.env.INTERNAL_SERVICE_TOKEN ??= 'test-internal-service-token-32-characters'
  process.env.BUSINESS_WEBHOOK_URL ??= 'http://localhost:4000/webhooks/core'
  process.env.EMAIL_DRIVER ??= 'console'
  process.env.WEB_APP_URL ??= 'http://localhost:3001'
  // Local .env may set AUTH_DEV_MOCK=1; that flag is development-only.
  process.env.AUTH_DEV_MOCK = '0'
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().default('3000'),

  // Database (Drizzle + Managed Postgres)
  DATABASE_URL: z.string().url(),        // Pooled for queries
  DIRECT_DATABASE_URL: z.string().url(), // Direct for migrations

  // Better Auth social providers (OAuth with a separate client ID and secret, independent of Supabase)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),
  APPLE_CLIENT_SECRET: z.string().optional(),
  APPLE_APP_BUNDLE_ID: z.string().default('com.tradiemate'),
  BETTER_AUTH_URL: z.string().url().optional(),

  // Better Auth secret
  JWT_SECRET: z.string().min(32),

  // Firebase
  FIREBASE_PROJECT_ID: z.string(),
  FIREBASE_CLIENT_EMAIL: z.string().email(),
  FIREBASE_PRIVATE_KEY: z.string(),

  // Stripe (AU)
  STRIPE_SECRET_KEY: z.string().startsWith('sk_'),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
  STRIPE_CONNECT_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  STRIPE_BILLING_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  STRIPE_AU_ACCOUNT_ID: z.string().optional(),

  // Redis (BullMQ)
  REDIS_URL: z.string().url(),

  // Twilio
  TWILIO_ACCOUNT_SID: z.string(),
  TWILIO_AUTH_TOKEN: z.string(),
  TWILIO_FROM_NUMBER: z.string().startsWith('+61'),

  // OpenAI
  OPENAI_API_KEY: z.string().optional(),

  // Xero
  XERO_CLIENT_ID: z.string(),
  XERO_CLIENT_SECRET: z.string(),

  // Sentry
  SENTRY_DSN: z.string().url().optional(),

  // ATO ABN lookup
  ATO_ABN_API_GUID: z.string(),

  // AWS Textract (OCR) — kept on AWS; R2 has no OCR service
  AWS_REGION: z.string().default('ap-southeast-2'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  // Cloudflare R2 (object storage — S3-compatible, replaces AWS S3)
  // Endpoint looks like: https://<accountid>.r2.cloudflarestorage.com
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ENDPOINT: z.string().url().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().default('tradiemate-docs'),
  // Public base URL for served objects (custom domain or r2.dev subdomain)
  R2_PUBLIC_URL: z.string().url().optional(),

  // Web + integrations
  WEB_APP_URL: z.string().url().optional(),
  // Business panel (ADR-0009 step 7): Better Auth trusted origin and cross-subdomain cookies.
  BUSINESS_PANEL_URL: z.string().url().optional(),
  // Parent domain for cookies shared by the app and panel (e.g. ".tradiemate.com"). Empty disables sharing.
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  AUTH_DEV_MOCK: z.enum(['0', '1']).default('0'),
  AUTH_REQUIRE_PROFILE: z.enum(['0', '1']).default('1'),
  AUTH_TRUSTED_PROXIES: z.string().optional(),
  AUTH_LEGACY_SUNSET: z.string().date().default('2027-03-01'),
  XERO_REDIRECT_URI: z.string().url().optional(),
  VAPI_WEBHOOK_SECRET: z.string().optional(),
  VAPI_DEFAULT_ASSISTANT_ID: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  MAPBOX_SECRET_TOKEN: z.string().optional(),

  // Licence registry APIs (optional per state)
  NSW_LICENCE_API_URL: z.string().url().optional(),
  QLD_LICENCE_API_URL: z.string().url().optional(),
  VIC_LICENCE_API_URL: z.string().url().optional(),

  // Business website service sync (ADR-0007: outbox -> business webhook + internal API)
  // Required in production. Optional in dev/test so the business service can be skipped.
  OUTBOX_WEBHOOK_SECRET: z.string().min(32).optional(),   // HMAC secret for signing webhooks sent to business
  BUSINESS_WEBHOOK_URL: z.string().url().optional(),       // receiving endpoint on the business worker
  API_KEY_PEPPER: z.string().min(32).optional(),           // HMAC pepper for partner API key hashes (ADR-0044)
  INTERNAL_SERVICE_TOKEN: z.string().min(32).optional(),   // bearer token for /internal/*
  INTERNAL_SERVICE_TOKEN_NEXT: z.string().min(32).optional(),
  INTERNAL_IP_ALLOWLIST: z.string().optional(),            // comma-separated CIDR/IP allowlist. Empty disables it

  // Email (ADR-0020) — provider-neutral sender for password reset
  EMAIL_DRIVER: z.enum(['ses', 'smtp', 'resend', 'console']).default(
    process.env.NODE_ENV === 'production' ? 'ses' : 'console',
  ),
  EMAIL_FROM: z.string().email().optional(),
  EMAIL_SMTP_URL: z.string().optional(),
  EMAIL_SMTP_HOST: z.string().optional(),
  EMAIL_SMTP_PORT: z.coerce.number().int().positive().optional(),
  EMAIL_SMTP_USER: z.string().optional(),
  EMAIL_SMTP_PASS: z.string().optional(),
  EMAIL_RESEND_API_KEY: z.string().optional(),
}).superRefine((value, ctx) => {
  if (value.AUTH_DEV_MOCK === '1' && process.env.NODE_ENV !== 'development') {
    ctx.addIssue({ code: 'custom', path: ['AUTH_DEV_MOCK'], message: 'AUTH_DEV_MOCK=1 requires NODE_ENV=development' })
  }
  if (value.NODE_ENV === 'production' && value.EMAIL_DRIVER === 'console') {
    ctx.addIssue({ code: 'custom', path: ['EMAIL_DRIVER'], message: 'EMAIL_DRIVER=console is not allowed in production' })
  }
  if (value.EMAIL_DRIVER !== 'console' && !value.EMAIL_FROM) {
    ctx.addIssue({ code: 'custom', path: ['EMAIL_FROM'], message: 'EMAIL_FROM is required for this email driver' })
  }
  if (value.EMAIL_DRIVER === 'smtp') {
    const hasUrl = Boolean(value.EMAIL_SMTP_URL)
    const hasHost = Boolean(value.EMAIL_SMTP_HOST && value.EMAIL_SMTP_PORT)
    if (!hasUrl && !hasHost) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_SMTP_URL'],
        message: 'Set EMAIL_SMTP_URL or EMAIL_SMTP_HOST + EMAIL_SMTP_PORT for the smtp driver',
      })
    }
  }
  if (value.EMAIL_DRIVER === 'resend' && !value.EMAIL_RESEND_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['EMAIL_RESEND_API_KEY'], message: 'EMAIL_RESEND_API_KEY is required for the resend driver' })
  }
})

// Use safeParse to provide better error messages if validation fails
const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('❌ Invalid environment variables:', JSON.stringify(result.error.format(), null, 2))
  process.exit(1)
}

export const env = result.data
export type Env = z.infer<typeof envSchema>
