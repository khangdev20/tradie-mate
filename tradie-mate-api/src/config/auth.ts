import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { phoneNumber, bearer } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { env } from './env'
import { tradies, tradieAuthMethods } from '../db/schema/tradies'
import { sendOtpSms } from '../services/sms.service'

/**
 * Better Auth — thay thế Supabase Auth.
 *
 * - Dùng chung Postgres qua Drizzle adapter.
 * - Email + mật khẩu, đăng nhập SĐT bằng OTP (gửi qua Twilio), Google, Apple.
 * - Better Auth quản bảng user/session/account/verification của riêng nó.
 *   `tradies.auth_user_id` trỏ tới `user.id` của Better Auth.
 *
 * Mỗi khi xác thực lần đầu, ta tạo bản ghi `tradies` tương ứng (nếu chưa có).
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

// Kiểu công khai hẹp cho phần ta thực sự dùng. Tránh phải đặt tên cho type suy
// luận của Better Auth (có zod lồng trong node_modules riêng) khi declaration: true.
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
    // Better Auth tạo bảng riêng tiền tố mặc định (user, session, account, verification).
  }),

  // Khớp kiểu cột uuid hiện có của tradies.auth_user_id.
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
    // ADR-0009 bước 7: cookie dùng chung giữa app và panel (sites.<app domain>).
    // Bật khi AUTH_COOKIE_DOMAIN được set (vd ".tradiemate.com"); để trống ở dev
    // một host localhost khác cổng vẫn gửi được cookie nên không cần.
    ...(env.AUTH_COOKIE_DOMAIN
      ? { crossSubDomainCookies: { enabled: true, domain: env.AUTH_COOKIE_DOMAIN } }
      : {}),
  },

  secret: env.JWT_SECRET,

  emailAndPassword: {
    enabled: true,
    // Không gửi email xác nhận — tradie xác thực bằng SĐT/compliance.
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
    // App React Native gửi Bearer token (không dùng cookie) — bật bearer plugin.
    bearer(),
    phoneNumber({
      // Gửi OTP qua Twilio. Không await để tránh làm chậm request.
      sendOTP: ({ phoneNumber: phone, code }) => {
        void sendOtpSms(phone, code)
      },
      expiresIn: 300, // 5 phút
      allowedAttempts: 3,
      // Cho phép đăng ký bằng SĐT: tạo email tạm vì schema user cần email.
      signUpOnVerification: {
        getTempEmail: (phone) => `${phone.replace(/[^\d]/g, '')}@phone.tradiemate.local`,
        getTempName: (phone) => phone,
      },
      // Sau khi xác thực SĐT, đảm bảo có bản ghi tradie.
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

  // Khi tạo user qua email/social, tự tạo bản ghi tradie tương ứng.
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
    // ADR-0009 bước 7: panel business signin qua core rồi quay lại panel.
    env.BUSINESS_PANEL_URL || 'http://localhost:4200',
    'tradiemate://',
  ],
})

// Xuất với kiểu hẹp AuthInstance (ép qua unknown) để declaration emit không cần
// tên type của zod lồng trong better-auth.
export const auth = _auth as unknown as AuthInstance
