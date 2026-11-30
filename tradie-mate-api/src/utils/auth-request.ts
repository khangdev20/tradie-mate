import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyReply, FastifyRequest } from 'fastify'

export const AUTH_CLIENT_IP_HEADER = 'x-tradiemate-client-ip'

export function betterAuthRequest(request: FastifyRequest, path: string, body: unknown, headers = fromNodeHeaders(request.headers)) {
  headers.set(AUTH_CLIENT_IP_HEADER, request.ip)
  const formEncoded = typeof body === 'string' && headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (body !== undefined && !formEncoded) headers.set('content-type', 'application/json')
  return new Request(new URL(path, `${request.protocol}://${request.host}`), {
    method: request.method,
    headers,
    body: formEncoded ? body : body === undefined ? undefined : JSON.stringify(body),
  })
}

export function forwardAuthCookies(reply: FastifyReply, headers: Headers) {
  const cookies = headers.getSetCookie()
  if (cookies.length > 0) reply.header('set-cookie', cookies)
}
