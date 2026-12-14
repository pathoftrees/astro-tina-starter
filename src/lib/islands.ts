import type { IslandRegistry } from '@tinacms/astro/experimental'
import { requestWithMetadata } from '@tinacms/astro'
import PageBody from '../components/PageBody.astro'
import NotFoundPage from '../components/NotFoundPage.astro'
import { WRAPPER, siteData } from './island-helpers'
import { moduleIslands } from '../blocks/registry.islands'

/**
 * The island route runs ON DEMAND INSIDE THE WORKER, where the D1 binding is
 * already available. So it queries the database directly rather than making an
 * HTTP request to its own /api/tina/gql.
 *
 * Going through the HTTP API does not work, and cannot be made to work cleanly:
 * that endpoint is authenticated, and a server-side `fetch` from the Worker to
 * its own origin carries none of the browser's credentials. Observed in
 * production on both hostnames —
 *
 *   custom domain  → Access returns 302   (blocked at the edge)
 *   workers.dev    → our provider returns 401 (blocked by JWT verification)
 *
 * — and either way the island renders nothing but "Island render failed" (500).
 *
 * Forwarding the incoming Access assertion would work, but it would spend a
 * round trip and re-run authentication to reach a database this code already
 * holds a binding to.
 *
 * The Cloudflare imports are deferred because this module is also imported by
 * the prerendered page (for `WRAPPER`), and `cloudflare:workers` does not
 * resolve in Node during `astro build`.
 */

export const islands: IslandRegistry = {
  page: {
    fetch: async (_request, params) => {
      const relativePath = params.get('relativePath') ?? 'home.md'

      /**
       * Under `astro dev` the D1 backend cannot even be IMPORTED: its module
       * graph resolves to a CJS `require("process/")`, which workerd's dev
       * module runner refuses. The island then answers "Island render failed",
       * which the CMS shows as an editing pane with no fields in it.
       *
       * So the try wraps the imports and nothing else. In the deployed Worker
       * they resolve, the fallback is unreachable, and any D1 or query error
       * after that point propagates as it should rather than being swallowed.
       *
       * This deliberately does NOT branch on `import.meta.env.DEV`. That was
       * the first attempt, and the built Worker came out with DEV inlined as
       * TRUE - the D1 path eliminated and a localhost datalayer URL shipped to
       * production. Verified by reading dist/, not assumed.
       */
      let backend: [typeof import('cloudflare:workers'), any]
      try {
        backend = await Promise.all([
          import('cloudflare:workers'),
          import('../../lib/tina-cloudflare/backend/request-database'),
        ])
      } catch {
        const { getPage } = await import('./data')
        const [page, site] = await Promise.all([getPage(relativePath), siteData()])
        return { ...(page as any), site }
      }

      const [{ env }, { databaseClientFor }] = backend
      const client = databaseClientFor(env as Record<string, any>)
      const [page, site] = await Promise.all([
        requestWithMetadata(client.queries.page({ relativePath })),
        siteData(client.queries),
      ])
      return { ...(page as any), site }
    },
    component: PageBody,
    wrapper: WRAPPER,
    propsFromData: (data: any) => ({ data: data?.data?.page, ...data?.site }),
  },

  /**
   * Site Settings, previewed on the 404 page: the header, the 404 words and the
   * footer, as one island (src/pages/404.astro). Same shape as `page`.
   */
  notFound: {
    fetch: async () => {
      let backend: [typeof import('cloudflare:workers'), any]
      try {
        backend = await Promise.all([
          import('cloudflare:workers'),
          import('../../lib/tina-cloudflare/backend/request-database'),
        ])
      } catch {
        const { tinaClient } = await import('./tina-client')
        const [settings, site] = await Promise.all([
          requestWithMetadata(tinaClient().queries.settings({ relativePath: 'index.json' })),
          siteData(),
        ])
        return { ...(settings as any), site }
      }
      const [{ env }, { databaseClientFor }] = backend
      const client = databaseClientFor(env as Record<string, any>)
      const [settings, site] = await Promise.all([
        requestWithMetadata(client.queries.settings({ relativePath: 'index.json' })),
        siteData(client.queries),
      ])
      return { ...(settings as any), site }
    },
    component: NotFoundPage,
    wrapper: WRAPPER,
    propsFromData: (data: any) => ({ settings: data?.data?.settings, locations: data?.site?.locations ?? [] }),
  },

  /** The installed modules' islands (team profiles, posts), from the registry:
      same shape as `page`, built by documentIsland in ./island-helpers. */
  ...moduleIslands,
}
