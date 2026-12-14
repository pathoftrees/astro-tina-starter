/**
 * Maps a stored upload path back to the real asset so Astro's build-time Sharp
 * pipeline can process it.
 *
 * Content stores a clean `/uploads/foo.jpg`. Astro needs the file to live under
 * `src/` to optimise it at all — it copies `public/` verbatim by design and
 * never touches it. The indirection keeps content portable and readable
 * rather than encoding where the build happens to keep its source files.
 *
 * Globbed eagerly because Astro can only resolve these at build time; a dynamic
 * import path would defeat it.
 */
export type UploadAsset = ImageMetadata

const uploads = import.meta.glob<{ default: UploadAsset }>(
  '/src/assets/uploads/**/*.{png,jpg,jpeg,webp,avif,gif}',
  { eager: true }
)

/**
 * SVGs, as built URLs. Sharp has nothing to do for a vector, but the file still
 * has to reach the build output: `/uploads/foo.svg` is only served by the dev
 * media plugin, so a plain <img> pointing there works in dev and 404s in
 * production. `?url` makes Vite emit the file and hand back its hashed path.
 */
const svgUploads = import.meta.glob<string>('/src/assets/uploads/**/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
})

const keyFor = (url: string) => `/src/assets/uploads/${url.replace(/^\/+uploads\/+/, '')}`

/**
 * @returns the resolved asset, or undefined for an external URL, an SVG, or a
 *          file not yet pulled from git — callers fall back to a plain <img>.
 */
export function resolveUpload(url?: string | null): UploadAsset | undefined {
  if (!url) return undefined
  return uploads[keyFor(url)]?.default
}

/** The built URL of an uploaded SVG, or undefined if it is not one. */
export function resolveSvgUpload(url?: string | null): string | undefined {
  if (!url) return undefined
  return svgUploads[keyFor(url)]
}
