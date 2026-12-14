import { createClient } from 'tinacms/dist/client'
import { queries } from '../../tina/__generated__/types'
import generated from '../../tina/__generated__/client'

/**
 * The generated client bakes in a single `url` at build time, but this project
 * needs two:
 *
 *   · prerender (Node, during `astro build`) → Tina's local datalayer on
 *     http://127.0.0.1:4001/graphql. There is no origin at build time, so a
 *     relative URL throws `TypeError: Invalid URL`.
 *   · /tina-island/[name] (on demand, inside the deployed Worker) → this
 *     deployment's own /api/tina/gql, which needs an absolute same-origin URL
 *     because `fetch` in a Worker has no document base to resolve against.
 *
 * Same bundle, two runtimes. So resolve the URL at call time instead of relying
 * on the constant, taking the build-time value from whatever Tina generated.
 *
 * `cache: false` is deliberate: the generated client carries an absolute
 * `cacheDir` from the build machine's filesystem, which does not exist inside a
 * Worker. The client's own docs flag this as the escape hatch for "an edge
 * runtime not auto-detected".
 */
/**
 * Tina bakes a single `url` into the generated client, and ours is deliberately
 * the relative '/api/tina/gql' so the ADMIN BUNDLE is always correct — that
 * value ships to the browser, where a relative URL is exactly right.
 *
 * Prerendering runs in Node, which has no origin to resolve a relative URL
 * against ("TypeError: Invalid URL"). So when the baked value is relative, fall
 * back to the local datalayer that `tinacms build --local` starts on port 4001.
 *
 * Deciding it here rather than in tina/config.ts matters: the config value is
 * compiled into the admin, so branching there on a build flag ships a broken
 * admin whenever the build command happens to look local — which the deploy
 * build does.
 */
/*
 * 127.0.0.1, never "localhost". The Tina GraphQL server binds whichever address
 * `localhost` resolves to FIRST, while Astro's prerender runs inside workerd,
 * which may resolve it to the other family. When they disagree every
 * getStaticPaths fetch dies with "Network connection lost" — and which family
 * comes first changed on this machine after a reboot, with no other change.
 */
/*
 * The first Cloudflare build after that change failed with the
 * same "Network connection lost" on its first request, while the same commit
 * built locally. `tinacms build --local` starts the server with a port and no
 * host, so which address it answers on depends on the machine. Rather than
 * pick one and hope, the build-time client tries each address in turn and
 * keeps the first that answers; scripts/probe-datalayer.mjs logs which ones
 * do on the build machine. The previous production build used localhost.
 */
const LOCAL_DATALAYERS = process.env.TINA_LOCAL_DATALAYER_URL
  ? [process.env.TINA_LOCAL_DATALAYER_URL]
  : ['http://127.0.0.1:4001/graphql', 'http://[::1]:4001/graphql', 'http://localhost:4001/graphql']

const BUILD_TIME_URLS = /^https?:\/\//.test(generated.apiUrl)
  ? [generated.apiUrl]
  : LOCAL_DATALAYERS

/**
 * An error the server itself returned (it answered, so the address is right)
 * rather than a failure to reach it. These are the two messages
 * tinacms/dist/client.js throws from requestFromServer.
 */
const isServerAnswer = (e: unknown) =>
  e instanceof Error && /^(Server responded with status code|Unable to fetch)/.test(e.message)

const clients = new Map<string, ReturnType<typeof createClient>>()

export function tinaClient(origin?: string) {
  const urls = origin ? [new URL('/api/tina/gql', origin).toString()] : BUILD_TIME_URLS
  const key = urls.join(' ')

  let client = clients.get(key)
  if (!client) {
    client = createClient({ url: urls[0], queries, cache: false })
    if (urls.length > 1) withFallback(client, urls)
    clients.set(key, client)
  }
  return client
}

/**
 * Try each URL until one answers, then use that one for every later request.
 * `request` takes a per-call `url` override (TinaClientRequestArgs), which is
 * what makes this possible without replacing the client.
 */
function withFallback(client: ReturnType<typeof createClient>, urls: string[]) {
  const request = client.request.bind(client)
  let chosen: string | undefined
  client.request = (async (args: any, options: any) => {
    if (chosen) return request({ ...args, url: chosen }, options)
    let lastError: unknown
    for (const url of urls) {
      try {
        const result = await request({ ...args, url }, options)
        chosen = url
        console.log(`[tina-client] build-time datalayer: ${url}`)
        return result
      } catch (e) {
        if (isServerAnswer(e)) {
          chosen = url
          throw e
        }
        lastError = e
        console.warn(`[tina-client] ${url} unreachable: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    throw lastError
  }) as typeof client.request
}
