import { OpenAPIHono } from '@hono/zod-openapi'
import { swaggerUI } from '@hono/swagger-ui'
import { cors } from 'hono/cors'
import { bodyLimit } from 'hono/body-limit'
import { healthRoute } from './routes/health.js'
import { recipesRoute } from './routes/recipes.js'
import { menuRoute } from './routes/menu.js'
import { authRoute } from './routes/auth.js'
import { profileRoute } from './routes/profile.js'
import { householdsRoute } from './routes/households.js'
import { cookSessionsRoute } from './routes/cook-sessions.js'
import { taxonomyRoute } from './routes/taxonomy.js'
import { ingredientsRoute } from './routes/ingredients.js'
import { pantryRoute } from './routes/pantry.js'
import { suggestionsRoute } from './routes/suggestions.js'
import { exportRoute } from './routes/export.js'
import { importRoute } from './routes/import.js'
import { configRoute } from './routes/config.js'
import { HTTPException } from 'hono/http-exception'
import { assertProductionConfig } from './config/production.js'
import { InvalidReferenceError } from './db/transaction.js'

assertProductionConfig()

export const app = new OpenAPIHono()

// Requests bigger than any real recipe/import are refused before parsing.
export const MAX_BODY_BYTES = 1024 * 1024
app.use(
  '*',
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: 'Payload too large' }, 413),
  }),
)

app.use(
  '*',
  cors({
    // Allow localhost (Expo web :8081, docker app :8080, Expo Go :19006, ...),
    // any private-LAN host so other devices on the router can reach the API,
    // and anything configured via CORS_ORIGIN for production.
    origin: (origin) => {
      if (!origin) return origin
      const allowed = process.env['CORS_ORIGIN']?.split(',').map((o) => o.trim()) ?? []
      if (allowed.includes(origin)) return origin
      if (/^https?:\/\/localhost(:\d+)?$/.test(origin)) return origin
      // RFC 1918 private ranges: 10.x, 172.16-31.x, 192.168.x (any port)
      if (
        /^https?:\/\/(?:10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2})(?::\d+)?$/.test(
          origin,
        )
      ) {
        return origin
      }
      return null
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
)

app.openAPIRegistry.registerComponent('securitySchemes', 'ApiKeyAuth', {
  type: 'apiKey',
  in: 'header',
  name: 'Authorization',
  description: 'API key as "Bearer <key>"',
})

app.openAPIRegistry.registerComponent('securitySchemes', 'BearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
})

// One JSON error shape for everything the routes don't handle themselves
app.onError((err, c) => {
  if (err instanceof InvalidReferenceError) return c.json({ error: err.message }, 400)
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
  // Postgres errors arrive wrapped by Drizzle; the SQLSTATE is on the cause
  const code = (err as { cause?: { code?: string } }).cause?.code ?? (err as { code?: string }).code
  if (code === '23503') return c.json({ error: 'Referenced item not found' }, 400)
  if (code === '23505') return c.json({ error: 'Already exists' }, 409)
  if (code === '22P02' || code === '22007' || code === '22008') {
    return c.json({ error: 'Invalid value' }, 400)
  }
  console.error(err)
  return c.json({ error: 'Internal server error' }, 500)
})
app.notFound((c) => c.json({ error: 'Not found' }, 404))

app.route('/', healthRoute)
app.route('/v1', importRoute)
app.route('/v1', recipesRoute)
app.route('/v1', menuRoute)
app.route('/auth', authRoute)
app.route('/auth', profileRoute)
app.route('/v1/households', householdsRoute)
app.route('/v1/cook-sessions', cookSessionsRoute)
app.route('/v1', taxonomyRoute)
app.route('/v1', ingredientsRoute)
app.route('/v1', pantryRoute)
app.route('/v1', suggestionsRoute)
app.route('/v1/config', configRoute)
app.route('/v1', exportRoute)

app.doc('/openapi.json', {
  openapi: '3.1.0',
  info: { title: 'Recetario API', version: '1.0.0' },
})

app.get('/docs', swaggerUI({ url: '/openapi.json' }))

console.log('@recetario/api starting')

// Start HTTP server when run directly (not in test environment)
if (process.env['NODE_ENV'] !== 'test') {
  const { serve } = await import('@hono/node-server')
  const port = Number(process.env['PORT'] ?? 3000)
  serve({ fetch: app.fetch, port })
  console.log(`🚀 API running at http://localhost:${port}`)
  console.log(`📖 Docs at http://localhost:${port}/docs`)
}

export default app
