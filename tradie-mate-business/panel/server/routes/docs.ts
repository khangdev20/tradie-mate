import type { FastifyPluginAsync } from 'fastify'
import { panelOpenApiDocument } from '@tradiemate/contracts'

export const docsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/docs/openapi.json', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return panelOpenApiDocument
  })

  app.get('/docs', async (_request, reply) => {
    reply.type('text/html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TradieMate Business Panel API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/docs/openapi.json',
      dom_id: '#swagger',
      deepLinking: true,
    })
  </script>
</body>
</html>`)
  })
}
