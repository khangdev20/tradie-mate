import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { env } from '../../config/env'
import { 
  sendOtpHandler, 
  verifyOtpHandler, 
  refreshHandler, 
  logoutHandler,
  emailRegisterHandler,
  emailLoginHandler,
  forgotPasswordHandler,
  resetPasswordHandler,
  oauthCallbackHandler,
  socialHandler,
  authMethodUnavailable,
  getAuthMethodsHandler,
  ssoHandler,
} from './handler'
import { 
  sendOtpSchema, 
  verifyOtpSchema, 
  refreshSchema, 
  logoutSchema,
  emailRegisterSchema,
  emailLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  oauthCallbackSchema,
  socialSchema,
  getAuthMethodsSchema
} from './schema'
import { requireAuth, requireProfileSession, sendProfileError } from '../../middleware/auth.middleware'
import { listSessionProfiles, resolveSessionProfile, SessionProfileError, switchSessionProfile } from '../../services/session-profile.service'

async function sunset(_request: FastifyRequest, reply: FastifyReply) {
  reply.header('Sunset', new Date(env.AUTH_LEGACY_SUNSET).toUTCString())
}

export async function authRoutes(fastify: FastifyInstance) {
  // Public — spec aliases + legacy paths
  fastify.post<{ Body: { phone: string } }>('/otp/send', { schema: sendOtpSchema }, sendOtpHandler)
  fastify.post<{ Body: { phone: string } }>('/request-otp', { schema: sendOtpSchema, onRequest: sunset }, sendOtpHandler)
  fastify.post<{ Body: { phone: string; otp: string } }>('/otp/verify', { schema: verifyOtpSchema }, verifyOtpHandler)
  fastify.post<{ Body: { phone: string; otp: string } }>('/verify-otp', { schema: verifyOtpSchema, onRequest: sunset }, verifyOtpHandler)
  fastify.post('/email/register', { schema: emailRegisterSchema }, emailRegisterHandler)
  fastify.post('/email/login', { schema: emailLoginSchema }, emailLoginHandler)
  fastify.post('/email/forgot-password', { schema: forgotPasswordSchema }, forgotPasswordHandler)
  fastify.post('/email/reset-password', { schema: resetPasswordSchema }, resetPasswordHandler)
  fastify.post('/social', { schema: socialSchema }, socialHandler)
  fastify.post<{ Body: { provider: 'google' | 'apple'; id_token: string } }>('/oauth/callback', { schema: oauthCallbackSchema, onRequest: sunset }, oauthCallbackHandler)
  fastify.post<{ Body: { provider?: string; idToken?: string } | undefined }>('/sso', { onRequest: sunset }, ssoHandler)
  fastify.post<{ Body: { refresh_token: string } }>('/refresh', { schema: refreshSchema, onRequest: sunset }, refreshHandler)

  // Protected
  fastify.get('/me', { preHandler: [requireProfileSession] }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    try {
      if (!request.authSession) throw new SessionProfileError(401, 'UNAUTHORIZED', 'A stored session is required')
      const { id, firstName, lastName } = request.tradie
      const context = await resolveSessionProfile(request.authSession, id)
      if (context.changed) reply.header('X-Profile-Changed', '1')
      return {
        account: { id, firstName, lastName },
        profiles: await listSessionProfiles(id),
        activeProfile: context.activeProfile,
      }
    } catch (error) {
      return sendProfileError(request, reply, error)
    }
  })

  fastify.post<{ Body: { profileId: string } }>('/profile', {
    preHandler: [requireProfileSession],
    schema: {
      body: { type: 'object', required: ['profileId'], properties: { profileId: { type: 'string', format: 'uuid' } } },
    },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    try {
      if (!request.authSession) throw new SessionProfileError(401, 'UNAUTHORIZED', 'A stored session is required')
      const activeProfile = await switchSessionProfile(request.authSession, request.tradie.id, request.body.profileId)
      return { activeProfile }
    } catch (error) {
      return sendProfileError(request, reply, error)
    }
  })

  fastify.post('/logout', {
    schema: logoutSchema,
    config: { skipAuthRenewal: true, skipProfileResolution: true },
    preHandler: [requireAuth]
  }, logoutHandler)

  fastify.get('/methods', {
    schema: getAuthMethodsSchema,
    preHandler: [requireAuth]
  }, getAuthMethodsHandler)

  fastify.post('/link/:provider', {
    onRequest: sunset,
    preHandler: [requireAuth]
  }, authMethodUnavailable)

  fastify.delete('/unlink/:provider', {
    onRequest: sunset,
    preHandler: [requireAuth]
  }, authMethodUnavailable)
}
