import { createLocalDatabase, createDatabase } from '@tinacms/datalayer'

/**
 * Build-time database. Two modes, neither of them the Worker.
 *
 * 1. `TINA_PUBLIC_IS_LOCAL=true` — a filesystem-backed local database, used by
 *    `tinacms build --local` when prerendering the site.
 * 2. CI indexing — D1 reached over its REST API, because indexing needs the
 *    content files and the database at the same time: a Worker has the binding
 *    but not the repo; CI has the repo but no binding.
 *
 * The Worker deliberately does NOT use this module. `abstract-level` auto-opens
 * on construction, and opening performs D1 binding I/O, which Workers refuses
 * outside a request context ("Database is not open"). The Worker builds its own
 * database per request in backend/request-database.ts.
 *
 * This file's existence is also what makes @tinacms/cli generate
 * `tina/__generated__/databaseClient` (`hasSelfHostedConfig()`).
 */
const isLocal = process.env.TINA_PUBLIC_IS_LOCAL === 'true'

/**
 * Indexing does not write to git.
 *
 * In @tinacms/graphql, `onPut`/`onDelete` are only reached from the document
 * write paths (`database.put`) and the IsomorphicBridge — `indexContent()`
 * writes into the level database via `contentLevel.batch()` and never through
 * the git provider. `createDatabase` still requires the argument, so this
 * stands in and THROWS rather than no-ops: if a future Tina version does try to
 * commit during indexing, the build fails loudly instead of silently dropping
 * a write.
 *
 * The practical win is that the GitHub PAT never has to exist in CI. It lives
 * in exactly one place — a Worker secret — which is one fewer copy to leak,
 * rotate, or explain to the owner.
 */
const refuseGitWrites = {
  onPut: async (path: string) => {
    throw new Error(
      `[tina] Indexing attempted a git write to "${path}". Indexing is not ` +
        'supposed to commit; the GitHub token is intentionally absent here. ' +
        'Re-check the assumption in tina/database.ts before adding it.'
    )
  },
  onDelete: async (path: string) => {
    throw new Error(`[tina] Indexing attempted a git delete of "${path}". See onPut above.`)
  },
}

async function indexingDatabase() {
  const [{ D1Level }, { D1HttpClient }] = await Promise.all([
    import('../lib/tina-cloudflare/d1-level/index.js'),
    import('../lib/tina-cloudflare/d1-level/http-client.js'),
  ])

  /*
   * The token that writes the index to D1. TINA_D1_TOKEN first: Cloudflare's
   * auto-created Workers Builds token has no D1 permission (its documented
   * permissions are Account Settings, Workers Scripts, KV and R2), so the
   * index needs a D1-only token of its own, and a name of its own keeps it
   * from replacing the token Wrangler deploys with. CLOUDFLARE_API_TOKEN is
   * the fallback for running this locally with a token in the shell.
   */
  const token = process.env.TINA_D1_TOKEN || process.env.CLOUDFLARE_API_TOKEN
  const {
    CLOUDFLARE_ACCOUNT_ID: accountId,
    CLOUDFLARE_D1_DATABASE_ID: databaseId,
    // Testing seam: point the client at a local server speaking D1's REST
    // envelope, so the real `tinacms build` indexing path can be exercised
    // without Cloudflare credentials or burning API rate limit.
    CLOUDFLARE_D1_ENDPOINT: endpoint,
  } = process.env
// GITHUB_BRANCH is the CONTENT branch and defaults to 'content' everywhere.
// It also keys the D1 index namespace, so a module disagreeing about it would
// index into one namespace while the admin reads another — which surfaces only
// as a confusing "GraphQL schema not found". Keep these defaults identical.
  const branch = process.env.GITHUB_BRANCH ?? 'content'

  const missing = Object.entries({ accountId, databaseId, token })
    .filter(([, v]) => !v)
    .map(([k]) => ({ accountId: 'CLOUDFLARE_ACCOUNT_ID', databaseId: 'CLOUDFLARE_D1_DATABASE_ID', token: 'TINA_D1_TOKEN' })[k] ?? k)

  if (missing.length) {
    throw new Error(
      `[tina] Indexing build is missing: ${missing.join(', ')}. ` +
        'Set TINA_PUBLIC_IS_LOCAL=true for a local build, or provide these for CI indexing.'
    )
  }

  return createDatabase({
    databaseAdapter: new D1Level({
      db: new D1HttpClient({ accountId, databaseId, token, endpoint }),
    }),
    gitProvider: refuseGitWrites,
    namespace: branch,
  })
}

/**
 * The local database is a CLIENT of the datalayer server that `tinacms dev` /
 * `tinacms build` start. Its port has to match the server's `--datalayer-port`,
 * and it does NOT learn that from the CLI: `TinaLevelClient` falls back to 9000
 * when no port is passed.
 *
 * `npm run build` runs its datalayer on 9100 so it can coexist with a running
 * dev server on 9000. With the port left unset here, the build's indexer
 * connected to 9000 instead — which silently "worked" whenever dev happened to
 * be running (it was indexing through dev's datalayer), and hung forever at
 * "Indexing local files" whenever dev was not. many-level queues requests until
 * a connection exists and never reconnects, so there is no error, just an idle
 * process. See CLAUDE.md, "The build hang".
 */
const datalayerPort = Number(process.env.TINA_DATALAYER_PORT) || undefined

export default isLocal
  ? createLocalDatabase({ port: datalayerPort })
  : await indexingDatabase()
