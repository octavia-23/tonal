import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { createApiApp } from './app'
import { getSessionSecret } from './auth'
import { getDbClient } from './db'

async function main() {
  // Fail fast in production if SESSION_SECRET is missing.
  getSessionSecret()

  const port = Number(process.env.PORT || 3001)
  const db = await getDbClient()
  const app = await createApiApp(db)

  // Ensure unknown /api/* paths return JSON 404 rather than SPA index.html
  app.all('/api/*', (c) => c.json({ error: 'API route not found' }, 404))

  // Serve built frontend static assets in production if dist/ exists
  const distDir = path.resolve(process.cwd(), 'dist')
  if (fs.existsSync(distDir)) {
    const MIME: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.json': 'application/json; charset=utf-8',
      '.woff2': 'font/woff2',
      '.ico': 'image/x-icon',
      '.xml': 'application/xml; charset=utf-8',
      '.agc': 'application/xml; charset=utf-8',
    }

    app.get('*', async (c) => {
      let decodedPath: string
      try {
        decodedPath = decodeURIComponent(c.req.path)
      } catch {
        return c.text('Bad Request', 400)
      }

      const reqPath = decodedPath === '/' ? '/index.html' : decodedPath
      const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '')
      const candidate = path.resolve(distDir, '.' + safePath)

      if (candidate.startsWith(distDir + path.sep)) {
        try {
          const stat = await fsp.stat(candidate)
          if (stat.isFile()) {
            const ext = path.extname(candidate).toLowerCase()
            const body = await fsp.readFile(candidate)
            const headers: Record<string, string> = {
              'Content-Type': MIME[ext] || 'application/octet-stream',
              'X-Content-Type-Options': 'nosniff',
            }
            if (reqPath.startsWith('/assets/')) {
              headers['Cache-Control'] = 'public, max-age=31536000, immutable'
            } else if (reqPath.startsWith('/real-photos/') || reqPath.startsWith('/real-configs/')) {
              headers['Cache-Control'] = 'public, max-age=86400, stale-while-revalidate=604800'
            } else if (ext === '.html') {
              headers['Cache-Control'] = 'no-cache'
            } else {
              headers['Cache-Control'] = 'public, max-age=3600'
            }
            return c.body(new Uint8Array(body), 200, headers)
          }
        } catch {
          // Fall through to SPA index.html
        }
      }

      const indexHtml = await fsp.readFile(path.join(distDir, 'index.html'))
      return c.body(new Uint8Array(indexHtml), 200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      })
    })
  }

  serve({ fetch: app.fetch, port }, (info) => {
    console.log(`Tonal API server listening on http://localhost:${info.port} (db: ${db.dialect})`)
  })
}

main().catch((err) => {
  console.error('Server startup failed:', err)
  process.exit(1)
})
