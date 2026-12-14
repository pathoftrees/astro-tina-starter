import { AbstractAuthProvider } from 'tinacms'

/**
 * The BROWSER half of Cloudflare Access auth.
 *
 * Tina has two independent auth surfaces and both must be supplied:
 *
 *   · BackendAuthProvider  (auth/cloudflare-access.js) — verifies the signed
 *     Access assertion on every request to /api/tina/gql.
 *   · AuthProvider         (this file) — what the admin SPA does about login.
 *
 * Leave this one unset and Tina falls back to TinaCloudAuthProvider, and the
 * admin presents a TinaCloud OAuth screen — for an account that does not exist,
 * on a project that deliberately has no TinaCloud dependency.
 *
 * There is nothing to log in to here: Cloudflare Access authenticated the user
 * before the admin HTML was ever served. If the browser rendered this page, it
 * holds a valid CF_Authorization cookie. So this provider asserts that fact and
 * gets out of the way.
 *
 * Why no token is returned: the backend reads `Cf-Access-Jwt-Assertion`, a
 * header Cloudflare injects at the edge — not the `Authorization` header. The
 * cookie reaches the API because AbstractAuthProvider.fetchWithToken calls
 * `fetch` without a `credentials` option, which defaults to `same-origin`, and
 * /api/tina/gql is same-origin. Adding a bearer token would achieve nothing and
 * would arm Tina's session-expired handling against a token we never issued.
 */
export class CloudflareAccessAuthProvider extends AbstractAuthProvider {
  /**
   * Access gates the document itself, so an unauthenticated user never reaches
   * the admin to call this. If a session expires mid-edit, a reload hits Access
   * and returns here authenticated.
   */
  async authenticate() {
    if (typeof window !== 'undefined') window.location.reload()
    return {}
  }

  /** Truthy enables the CMS. Reaching this page IS the proof of identity. */
  async getUser() {
    return true
  }

  /**
   * Deliberately an empty object rather than null: `authorize()` returns this
   * and `isAuthorized()` coerces it, so null would disable the CMS. Empty means
   * "authorized, no bearer token" — `getAccessToken()` then yields null and no
   * Authorization header is attached.
   */
  async getToken() {
    return {}
  }

  /** Ends the Access session itself, not just the Tina one. */
  async logout() {
    if (typeof window !== 'undefined') {
      window.location.href = '/cdn-cgi/access/logout'
    }
  }
}

export default CloudflareAccessAuthProvider

/**
 * Chooses the browser auth provider by looking at where the admin is actually
 * running, rather than at a build-time flag.
 *
 * This matters: `npm run build` sets TINA_PUBLIC_IS_LOCAL=true and `npm run
 * index` does not, and both regenerate the admin bundle. Branching on the env
 * var would make the deployed admin's login behaviour depend on which command
 * ran last — a bug that would appear only intermittently, and only in
 * production.
 *
 * The hostname is unambiguous and needs no coordination between scripts.
 * Evaluated in Node during the build there is no `window`, so it falls through
 * to the Access provider, which is the correct default for a deployed admin.
 */
export function browserAuthProvider(LocalAuthProvider: new () => any) {
  const host = typeof window === 'undefined' ? '' : window.location.hostname
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
  return isLocalhost ? new LocalAuthProvider() : new CloudflareAccessAuthProvider()
}
