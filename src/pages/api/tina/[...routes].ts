import type { APIRoute } from 'astro'
// Astro 6 removed `Astro.locals.runtime.env`; this is the supported way to
// reach Worker bindings and secrets from Astro 6 onwards.
import { env } from 'cloudflare:workers'
import { TinaNodeBackend, LocalBackendAuthProvider } from '@tinacms/datalayer'
import { databaseClientFor } from '../../../../lib/tina-cloudflare/backend/request-database'
import { createCloudflareAccessAuthProvider } from '../../../../lib/tina-cloudflare/auth/cloudflare-access.js'
import { fetchHandlerFor } from '../../../../lib/tina-cloudflare/backend/fetch-to-node.js'
import { mediaRoute } from '../../../../lib/tina-cloudflare/media/backend'
import { publishRoute } from '../../../../lib/tina-cloudflare/publish/backend.ts'

// On demand: this is the editing API. A site visitor never touches it.
export const prerender = false

/**
 * The database itself is built in tina/database.ts — Tina generates the
 * `databaseClient` wrapper (the object carrying the `.request()` method
 * TinaNodeBackend calls) from that file. Passing a raw Database from
 * createDatabase() here fails with "databaseClient.request is not a function".
 */

/**
 * Picks the auth provider, and refuses to start without one.
 *
 * The local bypass is gated on an explicit TINA_LOCAL_BACKEND=true. Anything
 * else REQUIRES the Cloudflare Access settings and throws when they are absent.
 * That direction matters: a missing-config path that silently fell back to
 * "allow" would hand write access to the site's repository to the internet.
 */
function authProvider() {
  const e = env as Record<string, any>

  if (e.TINA_LOCAL_BACKEND === 'true') {
    console.warn('[tina] LOCAL auth provider — no Access verification. Never deploy this.')
    return { ...LocalBackendAuthProvider(), extraRoutes: { ...mediaRoute(e), ...publishRoute(e) } }
  }

  const teamDomain = e.CF_ACCESS_TEAM_DOMAIN
  const aud = e.CF_ACCESS_AUD
  if (!teamDomain || !aud) {
    throw new Error(
      '[tina] Refusing to start: CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are required ' +
        'unless TINA_LOCAL_BACKEND=true. Failing closed rather than serving unauthenticated writes.'
    )
  }

  return {
    ...createCloudflareAccessAuthProvider({
      teamDomain,
      aud,
      allowedEmails: e.TINA_ALLOWED_EMAILS?.split(',').filter(Boolean),
    }),
    // TinaNodeBackend spreads the auth provider's extraRoutes alongside its own
    // `gql` route. Registered secure:true, so media writes go through the same
    // Access assertion check as content writes.
    extraRoutes: { ...mediaRoute(e), ...publishRoute(e) },
  }
}

export const ALL: APIRoute = async (context) => {
  // Built per request, not at module scope — see backend/request-database.ts.
  const handler = TinaNodeBackend({
    authProvider: authProvider(),
    databaseClient: databaseClientFor(env as Record<string, any>),
  })

  return fetchHandlerFor(handler)(context.request)
}
