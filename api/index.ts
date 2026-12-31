import { Hono } from 'hono'
import { createApiApp } from '../server/app'
import { getSessionSecret } from '../server/auth'
import { getDbClient } from '../server/db'

let appPromise: Promise<Hono> | null = null

function getApp(): Promise<Hono> {
  if (!appPromise) {
    appPromise = (async () => {
      // Fail fast if SESSION_SECRET is missing in production
      getSessionSecret()
      const db = await getDbClient()
      const api = await createApiApp(db)
      api.all('/api/*', (c) => c.json({ error: 'API route not found' }, 404))
      return api
    })().catch((err) => {
      appPromise = null
      throw err
    })
  }
  return appPromise
}

export default {
  async fetch(request: Request): Promise<Response> {
    const app = await getApp()
    return app.fetch(request)
  },
}
