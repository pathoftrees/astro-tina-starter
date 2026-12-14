import type { IslandRegistry } from '@tinacms/astro/experimental'
import { requestWithMetadata } from '@tinacms/astro'

/** The element every island renders in. Also used by the pages that place
    an island, so it lives apart from the registry (no import cycle). */
export const WRAPPER = { tag: 'div', className: 'tina-island' }

type Island = IslandRegistry[string]

/**
 * Site data for every island. Without it the editor's preview
 * rendered with no settings, locations or posts: a page's hero lost its
 * booking button and phone and the booking panel vanished, and a post lost
 * its call-to-action box. Plain queries, not requestWithMetadata, so none of this becomes an
 * editor form. Loads what the installed library items declare (item.ts
 * `siteData`).
 */
export async function siteData(queries?: any) {
  const [{ getSettings, getLocations, getAllPosts }, { siteDataNeeded }] = await Promise.all([
    import('./data'),
    import('../blocks/registry.schema'),
  ])
  const need = new Set<string>(siteDataNeeded)
  const [settings, locations, posts] = await Promise.all([
    need.has('settings') ? getSettings(queries) : null,
    need.has('locations') ? getLocations(queries) : [],
    need.has('posts') ? getAllPosts(queries) : [],
  ])
  return { settings, locations, posts, phone: locations[0]?.phone }
}

/**
 * An island for one document of a collection (a team member, a post): the
 * editor's preview of that document's page body. The reasoning behind its
 * shape, D1 in the Worker and the local datalayer under `astro dev`, is in
 * src/lib/islands.ts (the page island).
 */
export const documentIsland = (collection: string, component: any): Island => ({
  fetch: async (_request, params) => {
    const relativePath = params.get('relativePath') ?? ''
    let backend: [typeof import('cloudflare:workers'), any]
    try {
      backend = await Promise.all([
        import('cloudflare:workers'),
        import('../../lib/tina-cloudflare/backend/request-database'),
      ])
    } catch {
      const { tinaClient } = await import('./tina-client')
      const [doc, site] = await Promise.all([
        requestWithMetadata((tinaClient().queries as any)[collection]({ relativePath })),
        siteData(),
      ])
      return { ...(doc as any), site }
    }
    const [{ env }, { databaseClientFor }] = backend
    const client = databaseClientFor(env as Record<string, any>)
    const [doc, site] = await Promise.all([
      requestWithMetadata(client.queries[collection]({ relativePath })),
      siteData(client.queries),
    ])
    return { ...(doc as any), site }
  },
  component,
  wrapper: WRAPPER,
  // Site data too, so the preview has what the public page has: a post's
  // call-to-action box and a profile's booking buttons were missing before.
  propsFromData: (data: any) => ({ data: data?.data?.[collection], ...data?.site }),
})
