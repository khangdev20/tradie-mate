import { compile } from '@fastify/proxy-addr'
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'

type RequestHandlerOptions = {
  panelHostname: string
  trustedProxies: string[]
  panelApi: RequestListener
  storefront: RequestListener
  renderPanel: (request: IncomingMessage, response: ServerResponse) => Promise<void>
}

export function businessSurface(path: string, hostname: string | undefined, panelHostname: string) {
  if (path === '/health' || path === '/events/core') return 'panel'
  if (hostname !== panelHostname) return 'storefront'
  if (/^\/(?:v1|docs)(?:\/|$)/.test(path)) return 'panel'
  return 'ui'
}

export function createRequestHandler({
  panelHostname, trustedProxies, panelApi, storefront, renderPanel,
}: RequestHandlerOptions): RequestListener {
  const isTrustedProxy = compile(trustedProxies)
  return (request, response) => {
    const path = request.url?.split('?', 1)[0] ?? '/'

    const peer = request.socket.remoteAddress
    const forwardedHost = request.headers['x-forwarded-host']
    const host = peer && isTrustedProxy(peer, 0) && typeof forwardedHost === 'string'
      ? forwardedHost.slice(forwardedHost.lastIndexOf(',') + 1).trim()
      : request.headers.host
    const hostname = host?.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
    const surface = businessSurface(path, hostname, panelHostname)
    if (surface === 'storefront') {
      storefront(request, response)
      return
    }
    if (surface === 'panel') {
      panelApi(request, response)
      return
    }

    void renderPanel(request, response).catch((error) => {
      console.error('Panel request failed', error)
      if (response.headersSent) {
        response.destroy()
        return
      }
      response.writeHead(500).end('Internal Server Error')
    })
  }
}
