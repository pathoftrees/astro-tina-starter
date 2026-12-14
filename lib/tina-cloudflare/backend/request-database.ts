import { resolve } from '@tinacms/datalayer'
import { createDatabase } from '@tinacms/datalayer'
import { GitHubProvider } from 'tinacms-gitprovider-github'
import { queries } from '../../../tina/__generated__/types'
import { D1Level } from '../d1-level/index.js'
import { withDirtyTracking } from '../publish/backend.ts'

/**
 * Builds the Tina database client inside a request.
 *
 * This mirrors `tina/__generated__/databaseClient`, which cannot be used
 * directly here because it imports a module-scope database — and constructing
 * an abstract-level instance at module scope auto-opens it, performing D1
 * binding I/O outside a request context. Workers rejects that, and every query
 * then fails with "Database is not open".
 *
 * Keep this in step with the generated file if Tina changes its shape; the
 * generated version is committed alongside for comparison.
 */
export function databaseClientFor(env: Record<string, any>) {
// GITHUB_BRANCH is the CONTENT branch and defaults to 'content' everywhere.
// It also keys the D1 index namespace, so a module disagreeing about it would
// index into one namespace while the admin reads another — which surfaces only
// as a confusing "GraphQL schema not found". Keep these defaults identical.
  const branch = env.GITHUB_BRANCH ?? 'content'

  const gitProvider =
    env.GITHUB_OWNER && env.GITHUB_REPO && env.GITHUB_PERSONAL_ACCESS_TOKEN
      ? new GitHubProvider({
          owner: env.GITHUB_OWNER,
          repo: env.GITHUB_REPO,
          branch,
          token: env.GITHUB_PERSONAL_ACCESS_TOKEN,
        })
      : env.TINA_LOCAL_BACKEND === 'true'
        ? // Local: accept writes into D1 but do not attempt a commit.
          { onPut: async () => {}, onDelete: async () => {} }
        : (() => {
            throw new Error(
              '[tina] Refusing to start: GITHUB_OWNER, GITHUB_REPO and ' +
                'GITHUB_PERSONAL_ACCESS_TOKEN are required. Without them an editor ' +
                'would appear to save while nothing reached the repository.'
            )
          })()

  const database = createDatabase({
    databaseAdapter: new D1Level({ db: env.DB }),
    // Decorated so every write marks changes unpublished. Done here rather than
    // at each call site so no future write path can forget.
    gitProvider: withDirtyTracking(gitProvider, env),
    namespace: branch,
  })

  const request = async ({ query, variables, user }: any) => {
    const result = await resolve({
      config: { useRelativeMedia: true },
      database: await database,
      query,
      variables,
      verbose: true,
      ctxUser: user,
    })
    return {
      data: result.data as any,
      query,
      variables,
      errors: result.errors || null,
    }
  }

  return { queries: queries({ request } as any), request }
}
