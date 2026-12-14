/**
 * Tests the Access auth provider against locally minted JWTs.
 *
 * The point is the REJECTION cases. This provider is the only thing standing
 * between the public internet and write access to the site's git repository,
 * so each way of getting it wrong is asserted explicitly rather than assumed.
 */
import test from 'tape'
import { SignJWT, generateKeyPair, exportJWK, createLocalJWKSet } from 'jose'
import { createCloudflareAccessAuthProvider } from '../auth/cloudflare-access.js'

const TEAM = 'example-team'
const ISSUER = `https://${TEAM}.cloudflareaccess.com`
const AUD = 'a1b2c3d4e5f6000000000000000000000000000000000000000000000000aaaa'

const setup = async () => {
  const good = await generateKeyPair('RS256')
  const attacker = await generateKeyPair('RS256')

  const jwk = await exportJWK(good.publicKey)
  jwk.kid = 'key-1'
  jwk.alg = 'RS256'
  const jwks = createLocalJWKSet({ keys: [jwk] })

  const mint = ({
    key = good.privateKey,
    issuer = ISSUER,
    audience = AUD,
    email = 'owner@example.com',
    expiresIn = '1h',
    issuedAt,
  } = {}) => {
    let jwt = new SignJWT({ email })
      .setProtectedHeader({ alg: 'RS256', kid: 'key-1' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresIn)
    return jwt.sign(key)
  }

  return { mint, jwks, attacker }
}

const reqWith = (token) =>
  token === null
    ? { headers: {} }
    : { headers: { 'cf-access-jwt-assertion': token } }

test('accepts a valid Access assertion', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const result = await provider.isAuthorized(reqWith(await mint()))
  t.true(result.isAuthorized, 'authorized')
  t.is(result.email, 'owner@example.com', 'identity surfaced')
  t.end()
})

test('rejects when the header is absent', async (t) => {
  const { jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const result = await provider.isAuthorized(reqWith(null))
  t.false(result.isAuthorized, 'rejected')
  t.end()
})

test('rejects a token signed by a different key', async (t) => {
  const { mint, jwks, attacker } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const forged = await mint({ key: attacker.privateKey })
  const result = await provider.isAuthorized(reqWith(forged))
  t.false(result.isAuthorized, 'forged signature rejected')
  t.end()
})

test('rejects a token for a different Access application (wrong aud)', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  // A valid token from another app in the SAME Cloudflare account — the exact
  // case path-based trust would let through.
  const otherApp = await mint({ audience: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff' })
  const result = await provider.isAuthorized(reqWith(otherApp))
  t.false(result.isAuthorized, 'wrong audience rejected')
  t.end()
})

test('rejects a token from a different Access team (wrong iss)', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const result = await provider.isAuthorized(
    reqWith(await mint({ issuer: 'https://someone-else.cloudflareaccess.com' }))
  )
  t.false(result.isAuthorized, 'wrong issuer rejected')
  t.end()
})

test('rejects an expired token', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const past = Math.floor(Date.now() / 1000) - 7200
  const expired = await mint({ issuedAt: past, expiresIn: past + 60 })
  const result = await provider.isAuthorized(reqWith(expired))
  t.false(result.isAuthorized, 'expired rejected')
  t.end()
})

test('rejects a structurally invalid token', async (t) => {
  const { jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  for (const junk of ['', 'not-a-jwt', 'a.b.c', 'Bearer xyz']) {
    const result = await provider.isAuthorized(reqWith(junk))
    t.false(result.isAuthorized, `rejected: ${JSON.stringify(junk)}`)
  }
  t.end()
})

test('enforces the optional email allowlist', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({
    teamDomain: TEAM,
    aud: AUD,
    jwks,
    allowedEmails: ['Owner@Example.com', 'editor@example.org'],
  })

  const allowed = await provider.isAuthorized(reqWith(await mint()))
  t.true(allowed.isAuthorized, 'allowlisted identity accepted, case-insensitively')

  const denied = await provider.isAuthorized(
    reqWith(await mint({ email: 'stranger@example.com' }))
  )
  t.false(denied.isAuthorized, 'non-allowlisted identity rejected despite valid signature')
  t.end()
})

test('reads the assertion from a Fetch Headers object', async (t) => {
  const { mint, jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const headers = new Headers({ 'CF-Access-Jwt-Assertion': await mint() })
  const result = await provider.isAuthorized({ headers })
  t.true(result.isAuthorized, 'Fetch Headers supported for the Workers path')
  t.end()
})

test('never leaks token internals in the error message', async (t) => {
  const { mint, jwks, attacker } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  const forged = await mint({ key: attacker.privateKey })
  const result = await provider.isAuthorized(reqWith(forged))
  t.false(result.errorMessage.includes(forged), 'token not echoed back')
  t.is(result.errorMessage, 'Invalid Access assertion', 'generic message only')
  t.end()
})

test('requires configuration rather than failing open', async (t) => {
  t.throws(() => createCloudflareAccessAuthProvider({ aud: AUD }), /teamDomain/, 'teamDomain required')
  t.throws(() => createCloudflareAccessAuthProvider({ teamDomain: TEAM }), /aud/, 'aud required')
  t.end()
})

test('every denial carries errorCode 401 for res.statusCode', async (t) => {
  const { mint, jwks, attacker } = await setup()
  const provider = createCloudflareAccessAuthProvider({
    teamDomain: TEAM,
    aud: AUD,
    jwks,
    allowedEmails: ['owner@example.com'],
  })

  // Tina assigns isAuth.errorCode straight to res.statusCode, so a denial
  // without it produces `res.statusCode = undefined`.
  const denials = [
    ['missing header', reqWith(null)],
    ['garbage token', reqWith('not-a-jwt')],
    ['forged signature', reqWith(await mint({ key: attacker.privateKey }))],
    ['wrong aud', reqWith(await mint({ audience: 'f'.repeat(64) }))],
    ['not allowlisted', reqWith(await mint({ email: 'stranger@example.com' }))],
  ]

  for (const [name, req] of denials) {
    const result = await provider.isAuthorized(req)
    t.is(result.isAuthorized, false, `${name}: strictly false, not falsy`)
    t.is(result.errorCode, 401, `${name}: errorCode present`)
  }
  t.end()
})

test('fails closed on a malformed request object rather than throwing', async (t) => {
  const { jwks } = await setup()
  const provider = createCloudflareAccessAuthProvider({ teamDomain: TEAM, aud: AUD, jwks })

  // Tina's check is `=== false`, so an exception escaping here would be
  // treated as authorized by the caller.
  for (const bad of [undefined, null, {}, { headers: null }, { headers: 42 }]) {
    let result
    try {
      result = await provider.isAuthorized(bad)
    } catch (err) {
      t.fail(`threw on ${JSON.stringify(bad)}: ${err.message}`)
      continue
    }
    t.is(result.isAuthorized, false, `fails closed on ${JSON.stringify(bad)}`)
  }
  t.end()
})
