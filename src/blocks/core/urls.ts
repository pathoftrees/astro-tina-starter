/**
 * The only place a URL is built. Schema-safe: Tina's
 * `router` functions use it, so no .astro imports.
 *
 * A prefix per kind comes from site.config.json, e.g. "posts": { "path": "blog" }
 * gives /blog/<slug>/. Empty or absent means flat, as on the first site built on this.
 */
import siteConfig from '../../../site.config.json'

export type UrlKind = 'page' | 'post' | 'team'

const CONFIG_KEY: Record<UrlKind, string> = { page: 'pages', post: 'posts', team: 'team' }

const prefixFor = (kind: UrlKind): string =>
  String((siteConfig as any)[CONFIG_KEY[kind]]?.path ?? '').replace(/^\/+|\/+$/g, '')

const fileOf = (doc: any): string => String(doc?._sys?.filename ?? doc ?? '')

/** The route param: no leading or trailing slash, '' for the home page. */
export function slugFor(kind: UrlKind, doc: any): string {
  const file = fileOf(doc)
  if (kind === 'page' && file === 'home') return ''
  return [prefixFor(kind), file].filter(Boolean).join('/')
}

/** A site path, e.g. /blog/my-post/. Tina's routers pass trailingSlash: false. */
export function urlFor(kind: UrlKind, doc: any, { trailingSlash = true } = {}): string {
  const slug = slugFor(kind, doc)
  return slug ? `/${slug}${trailingSlash ? '/' : ''}` : '/'
}

/** The URL of page n of a list that starts at `base` (a site path ending in
    /): page 1 is base itself, later pages base + page/n/. */
export const listPageUrl = (base: string, n: number): string =>
  n === 1 ? base : `${base}page/${n}/`

/** The route param for page n (2 and on) of a page's post list. */
export const listPageSlug = (page: any, n: number): string =>
  [slugFor('page', page), 'page', String(n)].filter(Boolean).join('/')
