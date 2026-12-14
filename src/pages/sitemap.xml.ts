import type { APIRoute } from 'astro'
import { getAllPages } from '../lib/data'
import siteConfig from '../../site.config.json'
import { urlFor } from '../blocks/core/urls'
import { itemPaths } from '../blocks/registry.paths'

/**
 * The sitemap is GENERATED FROM THE CONTENT, at build time, from the same
 * source the pages themselves come from.
 *
 * It therefore cannot drift. The alternative is two systems describing the
 * same site and disagreeing (e.g. a sitemap plugin emitting `http://` URLs
 * while every canonical says `https://`). Here there is one source,
 * read once, so a page added in the CMS appears in the sitemap on the next
 * publish without anyone maintaining a list.
 *
 * Prerendered, so it is a static file served free from the CDN like any other —
 * no Worker invocation for a crawler hitting it.
 */
export const prerender = true

/** No trailing slash on the origin. Set in site.config.json. */
const SITE = siteConfig.siteUrl.replace(/\/$/, '')

export const GET: APIRoute = async () => {
  const [pages, fromItems] = await Promise.all([
    getAllPages(),
    Promise.all(itemPaths.map((p) => p.sitemap?.() ?? [])),
  ])

  const urls = [
    // Unlisted pages exist but are not advertised (a CV sent by link).
    ...pages.filter((page: any) => !page.unlisted).map((page: any) => {
      const path = urlFor('page', page)
      return { loc: `${SITE}${path}`, priority: path === '/' ? '1.0' : '0.8' }
    }),
    // What the installed modules add (team profiles, posts), from the same
    // rules as their routes (src/blocks/<item>/paths.ts).
    ...fromItems.flat().map((u) => ({ loc: `${SITE}${u.path}`, priority: u.priority })),
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <priority>${u.priority}</priority>\n  </url>`)
  .join('\n')}
</urlset>
`

  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } })
}
