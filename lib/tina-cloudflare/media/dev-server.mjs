/**
 * The media API and `/uploads/*`, served from the local filesystem in dev.
 *
 * WHY THIS EXISTS
 * In production both of these are Worker routes that talk to GitHub's Contents
 * API. Neither can run under `astro dev`: the module graph behind them resolves
 * to a CJS `require("process/")`, which workerd's dev module runner refuses. So
 * `/api/tina/media` 500s and `/uploads/*` 404s, the media browser shows broken
 * thumbnails, and uploading does nothing.
 *
 * Locally the files are simply on disk, in the very folder the production store
 * writes to, so this serves them directly. That makes the local media manager
 * behave like the deployed one, with one deliberate difference: an upload here
 * writes a file into the working tree instead of committing to `content`. That
 * is the right local behaviour — the file shows up in `git status` and is
 * committed with whatever else the change involves.
 *
 * It is a Vite plugin rather than an Astro route on purpose. An Astro route
 * would be compiled into the production Worker and would need to be excluded
 * again; a `serve`-only plugin cannot reach production at all.
 *
 * The response shapes here MUST match media/backend.ts, because the same
 * browser store (media/client.ts) consumes both.
 */
import fs from 'node:fs'
import path from 'node:path'

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|svg)$/i

const sendJson = (res, status, payload) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(payload))
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })

export function tinaLocalMedia({
  root = process.cwd(),
  // Defaults mirror media/backend.ts's cfg(). Uploads land under src/, NOT
  // public/ — Astro copies public/ verbatim and never optimises it.
  publicFolder = 'src/assets',
  mediaRoot = 'uploads',
} = {}) {
  const mediaDir = path.resolve(root, publicFolder, mediaRoot)

  /**
   * Resolve a media-root-relative path, refusing anything that escapes the
   * media directory. The client supplies these strings, so `..` and absolute
   * paths both have to be rejected rather than normalised away.
   */
  const resolveWithin = (rel) => {
    const clean = String(rel ?? '').replace(/^\/+/, '')
    const abs = path.resolve(mediaDir, clean)
    const prefix = mediaDir + path.sep
    if (abs !== mediaDir && !abs.startsWith(prefix)) return null
    return abs
  }

  const mediaObject = (directory, filename, isDir) => {
    const rel = [directory, filename].filter(Boolean).join('/').replace(/^\/+/, '')
    const src = `/${[mediaRoot, rel].filter(Boolean).join('/')}`.replace(/\/+/g, '/')
    return {
      type: isDir ? 'dir' : 'file',
      id: rel,
      filename,
      directory: directory ?? '',
      src,
      // The media browser renders `thumbnails`, not `src` — without these it
      // shows a generic file icon. Same three sizes pointing at one file, as
      // the production store does.
      ...(isDir ? {} : { thumbnails: { '75x75': src, '400x400': src, '1000x1000': src } }),
    }
  }

  return {
    name: 'tina-local-media',
    apply: 'serve',
    // Ahead of Astro's own handler, which would otherwise answer these first.
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        let url
        try {
          url = new URL(req.url, 'http://localhost')
        } catch {
          return next()
        }
        const pathname = decodeURIComponent(url.pathname)

        // ---- the media API ------------------------------------------------
        if (pathname === '/api/tina/media') {
          try {
            if (req.method === 'GET') {
              const directory = (url.searchParams.get('directory') ?? '').replace(/^\/+|\/+$/g, '')
              const dir = resolveWithin(directory)
              if (!dir) return sendJson(res, 400, { error: 'Invalid directory' })
              // An empty media folder does not exist in git either; not an error.
              if (!fs.existsSync(dir)) return sendJson(res, 200, { items: [] })

              const items = fs
                .readdirSync(dir, { withFileTypes: true })
                .filter((e) => e.isDirectory() || IMAGE_RE.test(e.name))
                .map((e) => mediaObject(directory, e.name, e.isDirectory()))
                .sort((a, b) =>
                  a.type === b.type
                    ? a.filename.localeCompare(b.filename)
                    : a.type === 'dir'
                      ? -1
                      : 1
                )
              return sendJson(res, 200, { items })
            }

            if (req.method === 'POST') {
              const body = await readBody(req)

              if (body.action === 'delete') {
                const abs = resolveWithin(body.id)
                if (!abs) return sendJson(res, 400, { error: 'Invalid id' })
                if (fs.existsSync(abs)) fs.rmSync(abs)
                return sendJson(res, 200, { ok: true })
              }

              if (!body.filename || !body.base64) {
                return sendJson(res, 400, { error: 'filename and base64 are required' })
              }

              const directory = (body.directory ?? '').replace(/^\/+|\/+$/g, '')
              const rel = [directory, body.filename].filter(Boolean).join('/')
              const abs = resolveWithin(rel)
              if (!abs) return sendJson(res, 400, { error: 'Invalid path' })

              fs.mkdirSync(path.dirname(abs), { recursive: true })
              fs.writeFileSync(abs, Buffer.from(body.base64, 'base64'))
              return sendJson(res, 200, mediaObject(directory, body.filename, false))
            }

            return sendJson(res, 405, { error: 'Method not allowed' })
          } catch (err) {
            return sendJson(res, 500, { error: err?.message ?? 'Media operation failed' })
          }
        }

        // ---- /uploads/* ---------------------------------------------------
        // Built pages reference /_astro/*.webp, so only the admin preview and
        // ContentImage's fallback ever ask for these.
        if (pathname.startsWith(`/${mediaRoot}/`)) {
          const abs = resolveWithin(pathname.slice(mediaRoot.length + 2))
          if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
            res.statusCode = 404
            return res.end('Not found')
          }
          res.setHeader('content-type', MIME[path.extname(abs).toLowerCase()] ?? 'application/octet-stream')
          // No caching in dev: a replaced file should show up on reload.
          res.setHeader('cache-control', 'no-store')
          return fs.createReadStream(abs).pipe(res)
        }

        return next()
      })
    },
  }
}
