#!/usr/bin/env node
/**
 * Build diagnostic: which addresses does Tina's build-time GraphQL server
 * answer on?
 *
 * WHY: the first production build after 93afdd4 failed on Cloudflare with
 * "Failed to get static paths … Network connection lost" on its first request
 * to the datalayer, while the same commit builds locally. 93afdd4 changed the
 * prerender's datalayer URL from localhost:4001 to 127.0.0.1:4001, and
 * `tinacms build --local` starts that server with a port and no host, so the
 * address it binds depends on the machine. This prints what is actually
 * reachable on the build machine, so the next failure (if any) says why
 * instead of leaving us to guess. src/lib/tina-client.ts tries the same
 * addresses in the same order.
 *
 * Runs between `tinacms build` (which starts the server) and `astro build`.
 * Never fails the build: it only reports.
 */
import dns from 'node:dns/promises'

const PORT = 4001
const CANDIDATES = [
  `http://127.0.0.1:${PORT}/graphql`,
  `http://[::1]:${PORT}/graphql`,
  `http://localhost:${PORT}/graphql`,
]

try {
  const addrs = await dns.lookup('localhost', { all: true })
  console.log(`[probe-datalayer] localhost resolves to ${addrs.map((a) => a.address).join(', ')}`)
} catch (e) {
  console.log(`[probe-datalayer] localhost lookup failed: ${e.message}`)
}

for (const url of CANDIDATES) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ __typename }' }),
      signal: AbortSignal.timeout(3000),
    })
    console.log(`[probe-datalayer] ${url} → HTTP ${res.status}`)
  } catch (e) {
    console.log(`[probe-datalayer] ${url} → ${e.cause?.code ?? e.name}: ${e.cause?.message ?? e.message}`)
  }
}
