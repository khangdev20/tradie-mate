import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { phoneNumber, bearer } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { env } from './env'
import { tradies, tradieAuthMethods } from '../db/schema/tradies'
import { sendOtpSms } from '../services/sms.service'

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

  const [existing] = await db
    .select()
    .from(tradies)
    .where(eq(tradies.authUserId, authUserId))
    .limit(1)

  if (existing) return existing

  const parts = (name || '').trim().split(' ')
  const firstName = parts[0] || 'New'
  const lastName = parts.slice(1).join(' ') || 'Tradie'

  const [created] = await db
    .insert(tradies)
    .values({
      authUserId,
      firstName,
      lastName,
      email: email ?? null,
      phone: phone ?? null,
      tradeType: 'OTHER',
      isActive: true,
      isOnboarded: false,
      hasPassword: provider === 'email',
    })
    .returning()

  await db
    .insert(tradieAuthMethods)
    .values({
      tradieId: created.id,
      provider,
      providerId: authUserId,
      email: email ?? null,
      phone: phone ?? null,
      isPrimary: true,
    })
    .onConflictDoNothing()

  return created
}

// Use a narrow public type for the features we use. This avoids naming Better Auth's
// inferred type, which references its nested Zod dependency, with declaration: true.
export interface AuthInstance {
  handler: (req: Request) => Promise<Response>
  api: {
    getSession: (opts: { headers: Headers }) => Promise<{
      session: { id: string; userId: string; expiresAt: Date; token: string }
      user: { id: string; email: string | null; name: string | null; phoneNumber?: string | null }
    } | null>
    [key: string]: any
  }
}

const _auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    // Better Auth creates its own tables with the default prefix (user, session, account, verification).
  }),

  // Match the existing UUID column type of tradies.auth_user_id.
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
    // ADR-0009 step 7: share cookies between the app and panel (sites.<app domain>).
    // Enable this by setting AUTH_COOKIE_DOMAIN (e.g. ".tradiemate.com"). Leave it empty in development
    // because cookies already work across ports on the same localhost host.
    ...(env.AUTH_COOKIE_DOMAIN
      ? { crossSubDomainCookies: { enabled: true, domain: env.AUTH_COOKIE_DOMAIN } }
      : {}),
  },

  secret: env.JWT_SECRET,

  emailAndPassword: {
    enabled: true,
    // Email confirmation is disabled. Tradies verify via phone and compliance checks.
    requireEmailVerification: false,
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    },
    apple: {
      clientId: process.env.APPLE_CLIENT_ID || '',
      clientSecret: process.env.APPLE_CLIENT_SECRET || '',
    },
  },

  plugins: [
    // Enable the bearer plugin for the React Native app, which sends bearer tokens without cookies.
    bearer(),
    phoneNumber({
      // Send the OTP via Twilio without awaiting it to keep the request fast.
      sendOTP: ({ phoneNumber: phone, code }) => {
        void sendOtpSms(phone, code)
      },
      expiresIn: 300, // 5 minutes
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
          email: user.email?.endsWith('@phone.tradiemate.local') ? null : user.email,
          name: user.name,
        })
      },
    }),
  ],

  // Create the corresponding tradie record automatically when a user signs up by email or social login.
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          const isPhoneTemp = user.email?.endsWith('@phone.tradiemate.local')
          await ensureTradie({
            authUserId: user.id,
            provider: isPhoneTemp ? 'phone' : 'email',
            email: isPhoneTemp ? null : user.email,
            name: user.name,
          })
        },
      },
    },
  },

  trustedOrigins: [
    env.WEB_APP_URL || 'http://localhost:3000',
    // ADR-0009 step 7: the business panel signs in through core and redirects back to the panel.
    env.BUSINESS_PANEL_URL || 'http://localhost:4200',
    'tradiemate://',
  ],
})

// Export the narrow AuthInstance type via an unknown cast so declaration emit can avoid naming
// better-auth's nested Zod types.
export const auth = _auth as unknown as AuthInstance
