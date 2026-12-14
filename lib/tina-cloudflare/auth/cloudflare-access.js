/**
 * A TinaCMS BackendAuthProvider that delegates authentication to Cloudflare Access.
 *
 * WHY THIS INSTEAD OF TINA'S OWN AUTH
 * Tina's self-hosted auth options are Auth.js, Clerk, or TinaCloud — each of
 * which means either infrastructure we maintain or a vendor who can start
 * charging. Cloudflare Access is already in front of the site, is free for up
 * to 50 users on the Zero Trust plan, and supports email one-time PIN, so the
 * site owner has no password to lose. Nothing to run, nothing to bill.
 *
 * WHY VERIFY THE JWT RATHER THAN TRUST THE PATH
 * It is tempting to put an Access policy on /admin and have isAuthorized()
 * return true, reasoning that nothing unauthenticated can reach the Worker.
 * That is network-position trust, and it fails open: anything that reaches the
 * origin by another route — a misconfigured policy, a preview deployment, a
 * future route added without a matching policy — would have full write access
 * to the git repository. Access signs an assertion; we verify it.
 *
 * Contract (tina.io/docs/reference/self-hosted/auth-provider/bring-your-own):
 *   { initialize?, isAuthorized(req, res) => Promise<{isAuthorized}>, extraRoutes? }
 */
import { createRemoteJWKSet, jwtVerify } from 'jose'

const HEADER = 'cf-access-jwt-assertion'

/** Works with Fetch `Headers`, a Node headers object, or a plain object. */
const readHeader = (req, name) => {
  const headers = req?.headers
  if (!headers) return undefined
  if (typeof headers.get === 'function') return headers.get(name) ?? undefined
  // Node lower-cases incoming header names, but do not rely on the caller.
  return (
    headers[name] ??
    headers[name.toLowerCase()] ??
    Object.entries(headers).find(([k]) => k.toLowerCase() === name)?.[1]
  )
}

/**
 * @param {object} options
 * @param {string} options.teamDomain  e.g. "example" for example.cloudflareaccess.com,
 *                                     or the full "example.cloudflareaccess.com"
 * @param {string} options.aud         the Access application's AUD tag
 * @param {string[]} [options.allowedEmails]  optional second gate on identity
 * @param {Function} [options.jwks]    injectable key set, for tests
 */
export function createCloudflareAccessAuthProvider({
  teamDomain,
  aud,
  allowedEmails,
  jwks,
}) {
  if (!teamDomain) throw new Error('cloudflare-access: teamDomain is required')
  if (!aud) throw new Error('cloudflare-access: aud is required')

  const host = teamDomain.includes('.')
    ? teamDomain
    : `${teamDomain}.cloudflareaccess.com`
  const issuer = `https://${host}`

  // createRemoteJWKSet caches keys and matches on `kid`, which is required:
  // Cloudflare rotates Access signing keys every 6 weeks and serves both the
  // current and previous key, so a pinned key would break on every rotation.
  const keyStore = jwks ?? createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`))

  const allowList = allowedEmails?.map((e) => e.trim().toLowerCase())

  /**
   * Two details of Tina's enforcement (@tinacms/datalayer, MakeNodeApiHandler)
   * dictate the shape of what we return, and both fail dangerously if ignored:
   *
   *   if (isAuth.isAuthorized === false) { res.statusCode = isAuth.errorCode; ... }
   *
   * 1. The test is a STRICT `=== false`. A thrown exception, a rejected
   *    promise, or a returned object missing the property all mean the request
   *    proceeds AS AUTHORIZED. So this function must never throw and must
   *    always set an explicit boolean — hence the outer try/catch that fails
   *    closed rather than propagating.
   * 2. `errorCode` is assigned straight to res.statusCode, so omitting it
   *    yields `res.statusCode = undefined`. Every denial returns 401.
   */
  const deny = (errorMessage) => ({
    isAuthorized: false,
    errorCode: 401,
    errorMessage,
  })

  return {
    async isAuthorized(req) {
      try {
        const token = readHeader(req, HEADER)
        if (!token) return deny('Missing Access assertion')

        // jose checks the signature, `exp` and `nbf`; issuer/audience are ours.
        const { payload } = await jwtVerify(token, keyStore, {
          issuer,
          audience: aud,
        })

        if (allowList?.length) {
          const email = String(payload.email ?? '').toLowerCase()
          if (!allowList.includes(email)) return deny('Identity not permitted')
        }

        return { isAuthorized: true, email: payload.email }
      } catch (err) {
        // Never echo the JWT or the underlying reason to the client, and never
        // let an exception escape — see note 1 above.
        return deny('Invalid Access assertion')
      }
    },
  }
}

export default createCloudflareAccessAuthProvider
