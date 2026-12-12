import { businessSurface } from './server/request-handler'
import { createWorkerRuntime, type BusinessWorkerEnv } from './server/worker-runtime'
import next from './.open-next/next-adapter.js'

let business: ReturnType<typeof createWorkerRuntime> | undefined

const worker = {
  async fetch(request: Request, env: BusinessWorkerEnv, ctx: ExecutionContext): Promise<Response> {
    try {
      business ??= createWorkerRuntime(env).catch((error) => {
        business = undefined
        throw error
      })
      const runtime = await business
      const url = new URL(request.url)
      const surface = businessSurface(url.pathname, url.hostname.toLowerCase().replace(/\.$/, ''), runtime.panelHostname)
      if (surface === 'ui') {
        if (request.method === 'GET' || request.method === 'HEAD') {
          const asset = await runtime.assets.fetch(request)
          if (asset.status !== 404) return asset
          await asset.body?.cancel()
        }
        return await next.fetch(request, env, ctx)
      }
      return await runtime.fetch(request, surface, ctx)
    } catch (error) {
      const local = env.BUSINESS_LOCAL_PREVIEW === '1'
      console.error('Business Worker request failed', error instanceof Error ? (local ? error.message : error.name) : 'UnknownError')
      return Response.json({ error: 'Business temporarily unavailable', code: 'TEMPORARILY_UNAVAILABLE' }, {
        status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' },
      })
    }
  },
}

export default worker
import type { ExecutionContext } from '@cloudflare/workers-types'
