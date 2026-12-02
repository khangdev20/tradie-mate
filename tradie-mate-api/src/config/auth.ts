import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { phoneNumber, bearer } from 'better-auth/plugins'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { eq, sql } from 'drizzle-orm'
import { db } from './db'
import { env } from './env'
import { tradies, tradieAuthMethods } from '../db/schema/tradies'
import * as authSchema from '../db/schema/better-auth'
import { sendOtpSms } from '../services/sms.service'
import { buildPasswordResetEmail, sendEmail } from '../services/email.service'
import { normalizeAustralianPhone, OTP_EXPIRY_SECONDS, OTP_SEND_PATH, reserveOtpSend } from '../services/auth-otp-limiter'
import { AUTH_CLIENT_IP_HEADER } from '../utils/auth-request'

export const RESET_PASSWORD_TOKEN_SECONDS = 30 * 60

function passwordResetPageUrl() {
  const base = env.WEB_APP_URL ?? (env.NODE_ENV !== 'production' ? 'http://localhost:3001' : undefined)
  if (!base) throw new Error('WEB_APP_URL is required to send password reset emails')
  return new URL('/reset-password', base).toString().replace(/\/$/, '')
}

export const AUTH_SESSION_SECONDS = 30 * 24 * 60 * 60
export const AUTH_DEV_MOCK_USER_ID = '00000000-0000-0000-0000-000000000000'

export const authWebOrigins = [
  env.BETTER_AUTH_URL,
  env.WEB_APP_URL ?? (env.NODE_ENV !== 'production' ? 'http://localhost:3001' : undefined),
  env.BUSINESS_PANEL_URL ?? (env.NODE_ENV !== 'production' ? 'http://localhost:4200' : undefined),
].flatMap((url) => url ? [new URL(url).origin] : [])

const cookieDomain = env.AUTH_COOKIE_DOMAIN?.trim().replace(/^\./, '').toLowerCase()
if (cookieDomain && (!env.BETTER_AUTH_URL || !env.WEB_APP_URL || !env.BUSINESS_PANEL_URL ||
    authWebOrigins.some((origin) => {
      const url = new URL(origin)
      return url.protocol !== 'https:' || (url.hostname !== cookieDomain && !url.hostname.endsWith(`.${cookieDomain}`))
    }))) {
  throw new Error('Shared auth cookies require HTTPS Core, official web and panel URLs on AUTH_COOKIE_DOMAIN')
}

const isPlaceholderEmail = (email?: string | null) => email?.toLowerCase().endsWith('@phone.tradiemate.local')

/**
 * Better Auth replaces Supabase Auth.
 *
 * - Share PostgreSQL through the Drizzle adapter.
 * - Email and password, phone OTP via Twilio, Google, and Apple sign-in.
 * - Better Auth manages its own user/session/account/verification tables.
 *   `tradies.auth_user_id` references Better Auth's `user.id`.
 *
 * On first sign-in, create the corresponding `tradies` record if needed.
 */

async function ensureTradie(opts: {
  authUserId: string
  provider: 'phone' | 'email' | 'google' | 'apple'
  email?: string | null
  phone?: string | null
  name?: string | null
}) {
  const { authUserId, provider, email, phone, name } = opts

  const lookup = () => db.select().from(tradies).where(eq(tradies.authUserId, authUserId)).limit(1)
  let [account] = await lookup()
  // Older installations and legacy phone identities can still need a Core row.
  if (!account) {
    const parts = (name && !name.includes('@') && name !== phone ? name : '').trim().split(/\s+/)
    const [created] = await db.insert(tradies).values({
      authUserId,
      firstName: parts[0] || 'New',
      lastName: parts.slice(1).join(' ') || 'Tradie',
      email: email ?? null,
      phone: phone ?? null,
      tradeType: 'OTHER',
      hasPassword: provider === 'email',
      onboardingStatus: phone ? 'PHONE_VERIFIED' : 'PHONE_PENDING',
    }).onConflictDoNothing({ target: tradies.authUserId }).returning()
    account = created ?? (await lookup())[0]
  }
  if (provider === 'email' && !account.hasPassword) {
    await db.update(tradies).set({ hasPassword: true }).where(eq(tradies.id, account.id))
  }
  if (provider === 'phone' && phone && !account.phone) {
    await db.update(tradies).set({
      phone: sql`coalesce(${tradies.phone}, ${phone})`,
      onboardingStatus: sql`case when ${tradies.onboardingStatus} = 'PHONE_PENDING' then 'PHONE_VERIFIED' else ${tradies.onboardingStatus} end`,
    }).where(eq(tradies.id, account.id))
  }

  await db
    .insert(tradieAuthMethods)
    .values({
      tradieId: account.id,
      provider,
      providerId: authUserId,
      email: email ?? null,
      phone: phone ?? null,
      isPrimary: true,
    })
    .onConflictDoNothing()

  return account
}

// Use a narrow public type for the features we use. This avoids naming Better Auth's
// inferred type, which references its nested Zod dependency, with declaration: true.
type SessionContext = {
  session: { id: string; userId: string; expiresAt: Date; token: string }
  user: { id: string; email: string | null }
}

export interface AuthInstance {
  handler: (req: Request) => Promise<Response>
  api: {
    getSession: (opts: { headers: Headers; returnHeaders: true; query?: { disableRefresh?: boolean; disableCookieCache?: boolean } }) =>
      Promise<{ response: SessionContext | null; headers: Headers }>
  }
}

const _auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: authSchema,
  }),

  // Match the existing UUID column type of tradies.auth_user_id.
  advanced: {
    ipAddress: { ipAddressHeaders: [AUTH_CLIENT_IP_HEADER] },
    database: {
      generateId: () => crypto.randomUUID(),
    },
    // ADR-0009 step 7: share cookies between the app and panel (sites.<app domain>).
    // Enable this by setting AUTH_COOKIE_DOMAIN (e.g. ".tradiemate.com"). Leave it empty in development
    // because cookies already work across ports on the same localhost host.
    ...(cookieDomain
      ? { useSecureCookies: true, crossSubDomainCookies: { enabled: true, domain: cookieDomain } }
      : {}),
  },

  secret: env.JWT_SECRET,
  // Better Auth can attach database errors containing session parameters.
  logger: { log: (level, message) => console[level](message) },
  session: {
    expiresIn: AUTH_SESSION_SECONDS,
    updateAge: 24 * 60 * 60,
    additionalFields: {
      activeProfileId: { type: 'string', required: false, returned: false, input: false },
    },
  },
  account: { accountLinking: { requireLocalEmailVerified: true, trustedProviders: [] } },
  user: {
    validateUserInfo: ({ user, source }) => {
      if (source.method !== 'phone-number' && isPlaceholderEmail(user.email)) {
        return { error: 'reserved_email', errorDescription: 'Use your existing sign-in method.' }
      }
    },
  },
  // The phone reset sender is not configured. Do not issue codes on that route.
  disabledPaths: ['/phone-number/request-password-reset', '/phone-number/reset-password'],
  rateLimit: { customRules: { [OTP_SEND_PATH]: false } },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== OTP_SEND_PATH && ctx.path !== '/phone-number/verify') return
      const phoneNumber = normalizeAustralianPhone(ctx.body?.phoneNumber)
      if (!phoneNumber) {
        throw APIError.fromStatus('BAD_REQUEST', { code: 'INVALID_PHONE_NUMBER', message: 'Enter a valid Australian mobile number.' })
      }
      if (ctx.path === OTP_SEND_PATH) {
        const ip = ctx.request?.headers.get(AUTH_CLIENT_IP_HEADER)
        let retryAfter: number
        try {
          if (!ip) throw new Error('Missing client address')
          retryAfter = await reserveOtpSend(phoneNumber, ip)
        } catch {
          throw APIError.fromStatus('SERVICE_UNAVAILABLE', { code: 'OTP_UNAVAILABLE', message: 'Text messages are temporarily unavailable. Try again shortly.' })
        }
        if (retryAfter > 0) {
          throw new APIError('TOO_MANY_REQUESTS', { code: 'RATE_LIMITED', message: 'Too many code requests. Try again later.' }, { 'Retry-After': String(retryAfter) })
        }
      }
      return { context: { body: { ...ctx.body, phoneNumber } } }
    }),
  },

  emailAndPassword: {
    enabled: true,
    // Email confirmation is disabled. Tradies verify via phone and compliance checks.
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: RESET_PASSWORD_TOKEN_SECONDS,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }) => {
      const resetUrl = `${passwordResetPageUrl()}?token=${encodeURIComponent(token)}`
      await sendEmail(buildPasswordResetEmail({ to: user.email, resetUrl }))
    },
  },

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: env.GOOGLE_CLIENT_SECRET ?? '',
    },
    apple: {
      clientId: env.APPLE_CLIENT_ID ?? '',
      clientSecret: env.APPLE_CLIENT_SECRET ?? '',
      audience: [env.APPLE_APP_BUNDLE_ID, ...(env.APPLE_CLIENT_ID ? [env.APPLE_CLIENT_ID] : [])],
    },
  },

  plugins: [
    // Enable the bearer plugin for the React Native app, which sends bearer tokens without cookies.
    bearer(),
    phoneNumber({
      sendOTP: async ({ phoneNumber: phone, code }) => {
        try {
          await sendOtpSms(phone, code)
        } catch {
          throw APIError.fromStatus('SERVICE_UNAVAILABLE', { code: 'OTP_UNAVAILABLE', message: 'Text messages are temporarily unavailable. Try again shortly.' })
        }
      },
      otpLength: 6,
      expiresIn: OTP_EXPIRY_SECONDS,
      allowedAttempts: 3,
      // Allow phone sign-up by generating a temporary email required by the user schema.
      signUpOnVerification: {
        getTempEmail: (phone) => `${phone.replace(/[^\d]/g, '')}@phone.tradiemate.local`,
        getTempName: (phone) => phone,
      },
      // Ensure a tradie record exists after phone verification.
      callbackOnVerification: async ({ phoneNumber: phone, user }) => {
        await ensureTradie({
          authUserId: user.id,
          provider: 'phone',
          phone,
          email: isPlaceholderEmail(user.email) ? null : user.email,
          name: user.name,
        })
      },
    }),
  ],

  // Database triggers provision identities. These hooks mirror the provider metadata.
  databaseHooks: {
    user: {
      create: {
        after: async (user, ctx) => {
          const isPhoneTemp = isPlaceholderEmail(user.email)
          const provider = ctx?.body?.provider ?? ctx?.params?.id
          await ensureTradie({
            authUserId: user.id,
            provider: isPhoneTemp ? 'phone' : provider === 'google' || provider === 'apple' ? provider : 'email',
            email: isPhoneTemp ? null : user.email,
            phone: isPhoneTemp && typeof user.phoneNumber === 'string' ? user.phoneNumber : null,
            name: user.name,
          })
        },
      },
    },
  },

  trustedOrigins: [
    ...authWebOrigins,
    'tradiemate://',
  ],
})

// Export the narrow AuthInstance type via an unknown cast so declaration emit can avoid naming
// better-auth's nested Zod types.
export const auth = _auth as unknown as AuthInstance
