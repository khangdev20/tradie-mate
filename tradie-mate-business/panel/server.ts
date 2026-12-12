import { createServer } from 'node:http'
import { loadEnvConfig } from '@next/env'
import next from 'next'
import { createRequestHandler } from './server/request-handler'

async function start() {
  const dev = process.argv.includes('--dev')
  if (!process.env.NODE_ENV) Object.assign(process.env, { NODE_ENV: dev ? 'development' : 'production' })
  loadEnvConfig(process.cwd(), dev)
  const port = Number(process.env.PORT ?? 4200)
  const hostname = '0.0.0.0'
  const server = createServer()
  const panel = next({ dev, hostname, port, httpServer: server })

  await panel.prepare()
  const { createBusinessRuntime } = await import('./server/runtime')
  const business = await createBusinessRuntime()
  server.on('request', createRequestHandler({
    panelHostname: business.panelHostname,
    trustedProxies: business.trustedProxies,
    panelApi: business.panelApi.routing,
    storefront: business.storefront.routing,
    renderPanel: panel.getRequestHandler(),
  }))

  let stopping = false
  function shutdown() {
    if (stopping) return
    stopping = true
    const deadline = setTimeout(() => process.exit(1), 10_000)
    deadline.unref()
    server.close(async () => {
      try {
        await business.close()
        await panel.close()
        process.exit(0)
      } catch (error) {
        console.error('Business Panel shutdown failed', error)
        process.exit(1)
      }
    })
  }

  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
  server.on('error', (error) => {
    console.error('Business Panel listener failed', error)
    process.exit(1)
  })
  server.listen(port, hostname, () => console.log(`Business Panel listening on port ${port}`))
}

void start().catch((error) => {
  console.error('Business Panel startup failed', error)
  process.exit(1)
})
