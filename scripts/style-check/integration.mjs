/**
 * Dev-only computed-style check.
 * - /__style-check: the page, injected only under `astro dev` (the hook's
 *   `command` is known when the config loads; nothing reaches a build).
 * - /__style-check/api: Vite dev middleware, so it runs in Node and can write
 *   files. Astro routes run inside workerd under the Cloudflare adapter, where
 *   node:fs is unavailable (a route version returned 500).
 *   GET ?tag=A               -> keys saved for tag A
 *   GET ?tag=A&key=K         -> that snapshot (404 if none)
 *   POST ?tag=A&key=K (body) -> saves it
 * Snapshots live in .style-check/<tag>/<key>.json at the repo root (gitignored).
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(process.cwd(), '.style-check')
const safe = (s) => (s ?? '').replace(/[^a-zA-Z0-9@_.-]/g, '_')

async function api(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const tag = safe(url.searchParams.get('tag')), key = url.searchParams.get('key')
  const send = (code, body, type = 'application/json') => { res.statusCode = code; res.setHeader('content-type', type); res.end(body) }
  if (!tag) return send(400, 'tag required', 'text/plain')
  const dir = path.join(ROOT, tag)
  if (req.method === 'POST') {
    if (!key) return send(400, 'key required', 'text/plain')
    const chunks = []
    for await (const c of req) chunks.push(c)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, safe(key) + '.json'), Buffer.concat(chunks))
    return send(200, 'ok', 'text/plain')
  }
  if (!key) return send(200, JSON.stringify((await readdir(dir).catch(() => [])).map((f) => f.replace(/\.json$/, ''))))
  try { return send(200, await readFile(path.join(dir, safe(key) + '.json'), 'utf8')) }
  catch { return send(404, 'not found', 'text/plain') }
}

export function styleCheck() {
  return {
    name: 'style-check',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev') return
        injectRoute({ pattern: '/__style-check', entrypoint: new URL('./page.astro', import.meta.url), prerender: false })
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/__style-check/api', (req, res, next) => api(req, res).catch(next))
      },
    },
  }
}
