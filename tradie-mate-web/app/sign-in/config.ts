function httpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.username || url.password || url.hash || url.search) return null
    return url.protocol === 'https:' || (loopback && url.protocol === 'http:') ? url : null
  } catch {
    return null
  }
}

export function signInConfig() {
  const dev = process.env.NODE_ENV === 'development'
  const core = httpUrl(process.env.CORE_AUTH_URL ?? (dev ? 'http://localhost:3000/api/auth' : ''))
  const web = httpUrl(process.env.WEB_APP_URL ?? (dev ? 'http://localhost:3001' : ''))
  const panel = httpUrl(process.env.BUSINESS_PANEL_URL ?? (dev ? 'http://localhost:4200' : ''))
  if (!core || !web || !panel || core.pathname.replace(/\/$/, '') !== '/api/auth') return null
  return {
    coreAuthUrl: `${core.origin}/api/auth`,
    coreApiUrl: core.origin,
    webOrigin: web.origin,
    panelOrigin: panel.origin,
  }
}

export function panelDestination(raw: string | string[] | undefined, panelOrigin: string) {
  const fallback = new URL('/sites', panelOrigin).href
  if (typeof raw !== 'string' || !raw) return fallback
  try {
    const url = new URL(raw)
    const path = url.pathname
    const allowedPath = /^\/(?:sites|edit-site|site-preview)\/?$/.test(path) ||
      /^\/dashboard(?:\/[a-z0-9-]+)*\/?$/.test(path)
    return url.origin === panelOrigin && !url.username && !url.password && allowedPath ? url.href : fallback
  } catch {
    return fallback
  }
}
