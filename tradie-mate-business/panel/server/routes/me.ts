import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { switchProfileBodySchema, type CoreApiClient } from '@tradiemate/contracts'
import { ApiError, forbiddenRole, mapCoreFailure, notFound, unauthorized, validation } from '../errors'

export type MeRouteOptions = { core: CoreApiClient }

/** Same credential selection as the session plugin: a bearer token wins over a cookie. */
function credentialOf(request: FastifyRequest): { kind: 'cookie' | 'bearer'; credential: string } {
  const bearer = request.headers.authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1]
  if (bearer) return { kind: 'bearer', credential: bearer }
  const cookie = request.headers.cookie
  if (cookie) return { kind: 'cookie', credential: cookie }
  throw unauthorized()
}

/**
 * GET /v1/me — session plus the Panel header context (org name, plan flags, switchable profiles).
 * Core being slow must not lock the user out of the shell: enrichment degrades to empty values.
 * POST /v1/me/profile — switch the active profile; core owns the session pointer (ADR-0009 profile model).
 */
export const meRoutes: FastifyPluginAsync<MeRouteOptions> = async (app, { core }) => {
  app.get('/v1/me', async (request) => {
    const session = await app.requireSession(request, true)

    const [context, flags] = await Promise.allSettled([
      core.getPanelContext(session.accountId, { profileId: session.profileId }),
      app.getFreshFlags(session.orgId),
    ])

    const profiles = context.status === 'fulfilled' ? context.value.profiles : []
    const orgName =
      context.status === 'fulfilled'
        ? context.value.orgName ?? profiles.find((p) => p.id === session.profileId)?.orgName ?? null
        : null
    const flagMap = flags.status === 'fulfilled' ? flags.value : {}

    return {
      ...session,
      orgName,
      plan: {
        website: app.planFlagOn(flagMap, 'website'),
        flags: flagMap as Record<string, boolean | number>,
      },
      profiles,
    }
  })

  app.post('/v1/me/profile', async (request) => {
    // Writes need the Panel origin and the current profile id like every other write.
    await app.requireSession(request)
    const body = switchProfileBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid profile body', body.error.issues)
    const credential = credentialOf(request)

    try {
      return await core.switchProfile({ ...credential, profileId: body.data.profileId })
    } catch (err) {
      const status = typeof err === 'object' && err && 'status' in err ? Number((err as { status: number }).status) : NaN
      const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code ?? '') : ''
      if (status === 404) throw notFound('Profile not found')
      if (status === 401) throw unauthorized()
      if (status === 403 && ['PROFILE_ENDED', 'ACCOUNT_INACTIVE'].includes(code)) {
        throw forbiddenRole('Your access to that profile has ended.')
      }
      if (err instanceof ApiError) throw err
      throw mapCoreFailure(err)
    }
  })
}
