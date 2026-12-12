import { requestTenantScope } from '@tradiemate/contracts/tenant-db'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { registerBusinessRoutes, type BuildAppOptions } from './business-routes'
import { ApiError } from './errors'

type RouteHandler = (request: FastifyRequest, reply: FastifyReply) => unknown
type ContentParser = (request: FastifyRequest, body: string, done: (error: Error | null, body?: unknown) => void) => void
type Plugin = (app: FastifyInstance, options?: unknown) => Promise<unknown>
const sharedPlugin = Symbol.for('skip-override')
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const logger = { warn: console.warn.bind(console), error: console.error.bind(console) }

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader()
  if (!reader) return ''
  let size = 0
  let body = ''
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) return body + decoder.decode()
      size += chunk.value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new PayloadTooLarge()
      }
      body += decoder.decode(chunk.value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

class PayloadTooLarge extends Error {}

export async function createFetchApp(opts: BuildAppOptions) {
  const routes = new Hono()
  if (opts.panelOrigin) {
    routes.use('*', cors({
      origin: opts.panelOrigin,
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'X-Expected-Profile-Id', 'Authorization', 'Idempotency-Key', 'If-Match'],
    }))
  }
  const registrations: Array<() => Promise<unknown>> = []
  const requestDefaults: Record<string, unknown> = {}

  function registrar(parent?: FastifyInstance) {
    const hooks: RouteHandler[] = []
    const parsers = new Map<string, { limit: number; parse: ContentParser }>()
    // Only the registration, decorators and body hooks used by Business plugins are needed here.
    const app = Object.create(parent ?? null)
    Object.assign(app, {
      log: logger,
      decorate(name: string, value: unknown) { app[name] = value },
      decorateRequest(name: string, value: unknown) { requestDefaults[name] = value },
      addHook(name: string, hook: RouteHandler) {
        if (name !== 'onRequest') throw new Error(`Unsupported Business Worker hook: ${name}`)
        hooks.push(hook)
      },
      addContentTypeParser(type: string, options: { bodyLimit?: number; parseAs: string }, parse: ContentParser) {
        if (options.parseAs !== 'string') throw new Error(`Unsupported Business Worker parser: ${options.parseAs}`)
        parsers.set(type, { limit: options.bodyLimit ?? 1_048_576, parse })
      },
      register(plugin: Plugin & { [sharedPlugin]?: boolean }, options?: unknown) {
        registrations.push(() => plugin(plugin[sharedPlugin] ? app : registrar(app), options))
      },
    })

    for (const method of methods) {
      app[method.toLowerCase()] = (path: string, handler: RouteHandler) => {
        routes.on(method, path === '/*' ? '*' : path, (ctx) => requestTenantScope(async () => {
          const raw = ctx.req.raw
          const url = new URL(raw.url)
          const headers = new Headers()
          if (url.pathname.startsWith('/v1/')) headers.set('Cache-Control', 'no-store')
          let status = 200
          let sent = false
          let payload: unknown
          const reply = {
            code(value: number) { status = value; return reply },
            header(name: string, value: string) { headers.set(name, value); return reply },
            type(value: string) { headers.set('Content-Type', value); return reply },
            send(value: unknown) { sent = true; payload = value; return reply },
          } as FastifyReply
          const query: Record<string, string | string[]> = Object.create(null)
          for (const name of new Set(url.searchParams.keys())) {
            const values = url.searchParams.getAll(name)
            query[name] = values.length === 1 ? values[0] : values
          }
          const req = {
            ...requestDefaults,
            id: crypto.randomUUID(), method: raw.method, url: url.pathname + url.search,
            hostname: url.hostname, headers: Object.fromEntries(raw.headers), query,
            params: path === '/*' ? { '*': decodeURIComponent(url.pathname.slice(1)) } : ctx.req.param(),
            log: logger,
          } as unknown as FastifyRequest

          try {
            for (const hook of hooks) await hook(req, reply)
            if (raw.body) {
              const type = raw.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
              const parser = parsers.get(type)
              const body = await readBody(raw, parser?.limit ?? 1_048_576)
              if (parser) {
                req.body = await new Promise((resolve, reject) => parser.parse(req, body, (err, value) => err ? reject(err) : resolve(value)))
              } else if (type === 'application/json' && body) {
                req.body = JSON.parse(body)
              }
            }
            const result = await handler(req, reply)
            if (!sent) payload = result
          } catch (error) {
            if (error instanceof ApiError) {
              status = error.statusCode
              payload = error.toBody()
              if (error.code === 'RATE_LIMITED') {
                const seconds = (error.details as { retryAfterSec?: number } | undefined)?.retryAfterSec
                if (seconds) headers.set('Retry-After', String(seconds))
              }
            } else if (error instanceof PayloadTooLarge || error instanceof SyntaxError) {
              status = error instanceof PayloadTooLarge ? 413 : 400
              payload = { error: status === 413 ? 'Request body too large' : 'Malformed request', code: 'VALIDATION' }
            } else {
              status = 500
              logger.error('Business handler failed', error instanceof Error ? error.name : 'UnknownError')
              payload = { error: 'Internal error', code: 'INTERNAL' }
            }
            headers.set('Content-Type', 'application/json; charset=utf-8')
          }
          if (status === 204 || status === 304 || payload === undefined) return new Response(null, { status, headers })
          if (payload instanceof ReadableStream || typeof payload === 'string') return new Response(payload, { status, headers })
          if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json; charset=utf-8')
          return new Response(JSON.stringify(payload), { status, headers })
        }))
      }
    }
    return app as FastifyInstance
  }

  registerBusinessRoutes(registrar(), opts)
  for (const register of registrations) await register()
  routes.notFound(() => Response.json({ error: 'Not found', code: 'NOT_FOUND' }, {
    status: 404, headers: { 'Cache-Control': 'no-store' },
  }))
  return routes
}
