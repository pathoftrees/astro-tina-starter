/**
 * Browser-side MediaStore backed by the repository, via our own media API.
 *
 * Tina's built-in repo-based store throws when self-hosting, and its suggested
 * alternatives (S3, Cloudinary) move images out of git — which would cost us
 * Astro's build-time Sharp optimisation. This store keeps them in the repo.
 *
 * Uploads are sent as base64 inside JSON rather than multipart/form-data,
 * because the Worker's Fetch→Node shim parses JSON bodies. We own both ends, so
 * the simpler wire format is free.
 *
 * Authentication is implicit: this is a same-origin request, so the
 * CF_Authorization cookie rides along and Cloudflare Access injects the
 * assertion the backend verifies. The media route is registered with
 * `secure: true`, so uploads are gated exactly like content writes.
 */

const API = '/api/tina/media'

/** ArrayBuffer → base64, chunked. */
function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  // String.fromCharCode(...bytes) blows the call stack on anything non-trivial,
  // so build the binary string in chunks.
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

const json = async (res: Response) => {
  if (!res.ok) {
    let detail = ''
    try {
      detail = ((await res.json()) as any)?.error ?? ''
    } catch {}
    throw new Error(detail || `Media request failed (${res.status})`)
  }
  return res.json()
}

export class RepoMediaStore {
  accept = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml'

  /**
   * 10 MB. GitHub's Contents API accepts more, but an image that large has no
   * business on a page — and the build-time optimiser should be fed something
   * sane. The media manager surfaces this as a friendly limit rather than a
   * failed upload.
   */
  maxSize = 10 * 1024 * 1024

  async persist(files: { directory: string; file: File }[]) {
    const uploaded = []
    for (const { directory, file } of files) {
      const base64 = toBase64(await file.arrayBuffer())
      const media = await json(
        await fetch(API, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            directory: (directory ?? '').replace(/^\/+|\/+$/g, ''),
            filename: file.name,
            base64,
          }),
        })
      )
      uploaded.push(media)
    }
    return uploaded
  }

  async list(options: { directory?: string } = {}) {
    const params = new URLSearchParams()
    if (options.directory) params.set('directory', options.directory)
    return json(await fetch(`${API}?${params}`))
  }

  async delete(media: { id: string }) {
    await json(
      await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: media.id }),
      })
    )
  }
}

export default RepoMediaStore
