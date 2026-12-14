import type { APIRoute } from 'astro'
import { env } from 'cloudflare:workers'

/**
 * Serves uploaded media straight from the repository.
 *
 * WHY: uploads live in `src/assets/uploads` so Astro can optimise them at
 * build time. Built pages therefore reference `/_astro/*.webp`, and nothing
 * serves `/uploads/...` as a static file any more.
 *
 * But `/uploads/foo.jpg` is what the media manager shows as a preview, and
 * what content stores. Between an upload and the next deploy that path would
 * 404 — the editor uploads a photo and sees a broken image, which is exactly
 * the kind of thing that fails a "can the owner do this unaided" test.
 *
 * This route closes that window by reading the file from git on demand.
 *
 * It is NOT in the visitor path: built pages point at `/_astro/`, so only the
 * admin preview (and ContentImage's fallback for an unresolvable asset) ever
 * reaches here.
 */
export const prerender = false

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
}

export const GET: APIRoute = async ({ params }) => {
  const e = env as Record<string, any>
  const rel = String(params.path ?? '')

  // Path traversal guard: this interpolates into a GitHub API URL.
  if (!rel || rel.includes('..')) return new Response('Not found', { status: 404 })

  const branch = e.GITHUB_BRANCH ?? 'main'
  const folder = e.TINA_PUBLIC_FOLDER ?? 'src/assets'
  const root = e.TINA_MEDIA_ROOT ?? 'uploads'
  const path = `${folder}/${root}/${rel}`.replace(/\/+/g, '/')

  const res = await fetch(
    `https://api.github.com/repos/${e.GITHUB_OWNER}/${e.GITHUB_REPO}/contents/${path}?ref=${branch}`,
    {
      headers: {
        accept: 'application/vnd.github.raw',
        authorization: `Bearer ${e.GITHUB_PERSONAL_ACCESS_TOKEN}`,
        'user-agent': 'tina-cloudflare-media',
      },
    }
  )

  if (!res.ok) return new Response('Not found', { status: 404 })

  const ext = rel.split('.').pop()?.toLowerCase() ?? ''
  return new Response(res.body, {
    headers: {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      // Short cache: the file is replaced by a build within a minute or two,
      // and a stale preview is more confusing than a re-fetch is expensive.
      'cache-control': 'private, max-age=60',
    },
  })
}
