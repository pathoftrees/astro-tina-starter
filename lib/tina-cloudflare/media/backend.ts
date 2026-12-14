/**
 * Repo-based media for SELF-HOSTED TinaCMS.
 *
 * Tina's own repo-based media store refuses to run when self-hosting — it is
 * served by TinaCloud's assets API, and `TinaMediaStore.setup()` throws
 * `E_SELF_HOSTED_MEDIA` for a custom content API. Its advice is to use S3,
 * Cloudinary or similar. We keep images in git instead, because that is what
 * lets Astro optimise them with Sharp at build time — which matters when ~80%
 * of visitors are on phones.
 *
 * So this is the missing half: a media API that reads and writes the repository
 * directly through GitHub's Contents API.
 *
 * It talks to GitHub directly rather than through Tina's `GitHubProvider`
 * because that provider does `Base64.encode(value)` on a string. Images are
 * binary; round-tripping them through a JS string would corrupt them. Here the
 * client sends base64 and we hand exactly those bytes to GitHub.
 */

import { PublishStateStore } from '../publish/state.ts'

const GITHUB_API = 'https://api.github.com'

type Env = Record<string, any>

const cfg = (env: Env) => {
  const owner = env.GITHUB_OWNER
  const repo = env.GITHUB_REPO
  const branch = env.GITHUB_BRANCH ?? 'content'
  const token = env.GITHUB_PERSONAL_ACCESS_TOKEN
  // Uploads land under src/, NOT public/. Astro copies public/ verbatim and
  // never processes it, so an image there ships unoptimised no matter what the
  // component does. src/assets is what the build-time Sharp pipeline can see.
  // The URL stored in content stays `/uploads/...` either way — see publicSrc.
  const publicFolder = env.TINA_PUBLIC_FOLDER ?? 'src/assets'
  const mediaRoot = env.TINA_MEDIA_ROOT ?? 'uploads'
  return { owner, repo, branch, token, publicFolder, mediaRoot }
}

const gh = async (env: Env, path: string, init: RequestInit = {}) => {
  const { token } = cfg(env)
  const res = await fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'tina-cloudflare-media',
      'x-github-api-version': '2022-11-28',
      ...(init.headers ?? {}),
    },
  })
  return res
}

/** Repo path for a media-root-relative path, e.g. "a.jpg" → "public/uploads/a.jpg" */
const repoPath = (env: Env, rel: string) => {
  const { publicFolder, mediaRoot } = cfg(env)
  const clean = rel.replace(/^\/+/, '')
  return [publicFolder, mediaRoot, clean].filter(Boolean).join('/').replace(/\/+/g, '/')
}

/** The URL the SITE will serve this from once deployed: "/uploads/a.jpg" */
const publicSrc = (env: Env, rel: string) => {
  const { mediaRoot } = cfg(env)
  return `/${[mediaRoot, rel.replace(/^\/+/, '')].filter(Boolean).join('/')}`.replace(/\/+/g, '/')
}

/**
 * Builds the Media object themedia manager consumes.
 *
 * `thumbnails` is what makes the media browser show a picture instead of a
 * generic file icon — it renders `thumbnails`, not `src`. Tina's own local
 * store points all three sizes at the same URL, and so do we: there is no
 * resizing service in front of these, and the browser scales them down for a
 * grid perfectly well.
 */
function mediaObject(env: Env, directory: string, filename: string, isDir: boolean) {
  const rel = [directory, filename].filter(Boolean).join('/').replace(/^\/+/, '')
  const src = publicSrc(env, rel)
  return {
    type: isDir ? 'dir' : 'file',
    id: rel,
    filename,
    directory,
    src,
    ...(isDir ? {} : { thumbnails: { '75x75': src, '400x400': src, '1000x1000': src } }),
  }
}

async function list(env: Env, directory: string) {
  const dir = repoPath(env, directory ?? '')
  const { branch } = cfg(env)
  const res = await gh(env, `/repos/${cfg(env).owner}/${cfg(env).repo}/contents/${dir}?ref=${branch}`)

  // An empty media folder simply does not exist in git — not an error.
  if (res.status === 404) return { items: [] }
  if (!res.ok) throw new Error(`GitHub list failed: ${res.status}`)

  const entries = (await res.json()) as any[]
  const items = entries
    .filter((e) => e.type === 'dir' || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(e.name))
    .map((e) => mediaObject(env, directory ?? '', e.name, e.type === 'dir'))

  // Directories first, then alphabetical — matches what editors expect.
  items.sort((a, b) =>
    a.type === b.type ? a.filename.localeCompare(b.filename) : a.type === 'dir' ? -1 : 1
  )
  return { items }
}

async function upload(env: Env, body: { directory?: string; filename: string; base64: string }) {
  const rel = [body.directory, body.filename].filter(Boolean).join('/').replace(/^\/+/, '')
  const path = repoPath(env, rel)
  const { owner, repo, branch } = cfg(env)

  // Overwriting requires the current blob sha; absent means a new file.
  let sha: string | undefined
  const existing = await gh(env, `/repos/${owner}/${repo}/contents/${path}?ref=${branch}`)
  if (existing.ok) sha = ((await existing.json()) as any).sha

  const res = await gh(env, `/repos/${owner}/${repo}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `Upload ${rel} with TinaCMS`,
      content: body.base64,
      branch,
      ...(sha ? { sha } : {}),
    }),
  })
  if (!res.ok) throw new Error(`GitHub upload failed: ${res.status} ${await res.text()}`)

  // An uploaded image is an unpublished change like any other.
  await new PublishStateStore(env.DB).markDirty()

  return mediaObject(env, body.directory ?? '', body.filename, false)
}

async function remove(env: Env, rel: string) {
  const path = repoPath(env, rel)
  const { owner, repo, branch } = cfg(env)

  const existing = await gh(env, `/repos/${owner}/${repo}/contents/${path}?ref=${branch}`)
  if (!existing.ok) return // already gone
  const sha = ((await existing.json()) as any).sha

  const res = await gh(env, `/repos/${owner}/${repo}/contents/${path}`, {
    method: 'DELETE',
    body: JSON.stringify({ message: `Delete ${rel} with TinaCMS`, sha, branch }),
  })
  if (!res.ok) throw new Error(`GitHub delete failed: ${res.status}`)

  await new PublishStateStore(env.DB).markDirty()
}

/**
 * A route for TinaNodeBackend's `extraRoutes`, which it spreads alongside its
 * own `gql` route. `secure: true` puts it behind the same auth check, so media
 * writes require a verified Cloudflare Access assertion exactly as content
 * writes do.
 */
export function mediaRoute(env: Env) {
  return {
    media: {
      secure: true,
      handler: async (req: any, res: any) => {
        const send = (status: number, payload: unknown) => {
          res.statusCode = status
          res.write(JSON.stringify(payload))
          res.end()
        }

        try {
          const url = new URL(req.url, 'http://localhost')

          if (req.method === 'GET') {
            return send(200, await list(env, url.searchParams.get('directory') ?? ''))
          }

          if (req.method === 'POST') {
            const body = req.body ?? {}
            if (body.action === 'delete') {
              await remove(env, body.id)
              return send(200, { ok: true })
            }
            if (!body.filename || !body.base64) {
              return send(400, { error: 'filename and base64 are required' })
            }
            return send(200, await upload(env, body))
          }

          return send(405, { error: 'Method not allowed' })
        } catch (err: any) {
          console.error('[tina-media]', err?.message)
          return send(500, { error: err?.message ?? 'Media operation failed' })
        }
      },
    },
  }
}
