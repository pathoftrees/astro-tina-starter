import { PublishStateStore, STALE_PUBLISH_MS } from './state.ts'

/**
 * The Publish API: fast-forwards `main` to `content`.
 *
 * Registered through the auth provider's `extraRoutes`, so it sits behind the
 * same verified Cloudflare Access assertion as content writes. Publishing is a
 * privileged action — it is what puts changes in front of the public.
 *
 *   GET  /api/tina/publish  → current state + what would go live
 *   POST /api/tina/publish  → claim, fast-forward, record the outcome
 */

const GITHUB_API = 'https://api.github.com'

/**
 * Injected by Vite at build time (see astro.config.mjs). Declared rather than
 * imported so the module still type-checks outside a Vite build.
 */
declare const __BUILD_SHA__: string
const BUILD_SHA = typeof __BUILD_SHA__ === 'string' ? __BUILD_SHA__ : 'unknown'

type Env = Record<string, any>

const cfg = (env: Env) => ({
  owner: env.GITHUB_OWNER,
  repo: env.GITHUB_REPO,
  content: env.GITHUB_BRANCH ?? 'content',
  production: env.GITHUB_PRODUCTION_BRANCH ?? 'main',
  token: env.GITHUB_PERSONAL_ACCESS_TOKEN,
})

const gh = (env: Env, path: string, init: RequestInit = {}) =>
  fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${cfg(env).token}`,
      'user-agent': 'tina-cloudflare-publish',
      'x-github-api-version': '2022-11-28',
      ...(init.headers ?? {}),
    },
  })

/**
 * What would go live: the commits and files on `content` that `main` lacks.
 *
 * Drives the per-page "this page has unpublished changes" badge, so the editor
 * can see exactly what Publish will do rather than trusting a global flag.
 */
async function pendingChanges(env: Env) {
  const { owner, repo, content, production } = cfg(env)
  const res = await gh(env, `/repos/${owner}/${repo}/compare/${production}...${content}`)

  // A failed check must NOT look like "nothing to publish". Returning a clean
  // shape here rendered as "Everything is published" while Tina was committing
  // straight to production — the worst possible failure mode for a status
  // display, because it is indistinguishable from success.
  if (!res.ok) {
    return {
      files: [] as string[],
      commits: 0,
      diverged: false,
      checkFailed: `Could not compare branches (${res.status}). Publish status is unknown.`,
    }
  }

  const data = (await res.json()) as any
  return {
    files: (data.files ?? []).map((f: any) => f.filename),
    commits: data.ahead_by ?? 0,
    checkFailed: null as string | null,
    // `main` holding commits `content` lacks means a fast-forward is impossible.
    // Surfaced so the UI can say so before the button is pressed.
    diverged: (data.behind_by ?? 0) > 0,
  }
}

async function branchSha(env: Env, branch: string) {
  const { owner, repo } = cfg(env)
  const res = await gh(env, `/repos/${owner}/${repo}/git/ref/heads/${branch}`)
  if (!res.ok) throw new Error(`Could not read branch "${branch}" (${res.status})`)
  return ((await res.json()) as any).object.sha as string
}

/**
 * The fast-forward itself.
 *
 * `force: false` is the whole safety property: GitHub rejects the update with
 * 422 unless it is a true fast-forward. `main` is the record of what was live,
 * so it must never be rewritten — a divergence has to be resolved by bringing
 * those commits onto `content`, not by overwriting history.
 */
async function fastForward(env: Env) {
  const { owner, repo, content, production } = cfg(env)
  const sha = await branchSha(env, content)

  const res = await gh(env, `/repos/${owner}/${repo}/git/refs/heads/${production}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha, force: false }),
  })

  if (!res.ok) {
    const body = await res.text()
    if (res.status === 422) {
      throw new Error(
        `Not a fast-forward: "${production}" has commits that "${content}" does not. ` +
          `Merge ${production} into ${content}, then publish again. (${body})`
      )
    }
    throw new Error(`GitHub refused the update (${res.status}): ${body}`)
  }

  return sha
}

/** Shown in the admin when a publish's build never goes live. */
export const BUILD_DID_NOT_GO_LIVE =
  'The new version did not go live within 10 minutes, so its build most likely failed. ' +
  'Nothing you saved is lost, and your live site is unchanged. Tell your developer: ' +
  'publishing again will not help until the build is fixed.'

export function publishRoute(env: Env) {
  const store = new PublishStateStore(env.DB)

  return {
    publish: {
      secure: true,
      handler: async (req: any, res: any) => {
        const send = (status: number, payload: unknown) => {
          res.statusCode = status
          res.write(JSON.stringify(payload))
          res.end()
        }

        try {
          if (req.method === 'GET') {
            let [state, pending] = await Promise.all([store.get(), pendingChanges(env)])

            /**
             * A publish is not finished when the branch moves — it is finished
             * when the new build is serving. Saying "everything is published"
             * during the ~90s build is untrue, and it is exactly the moment the
             * owner checks whether their change went out.
             *
             * The Worker answering this request IS the deployment. Once its
             * baked-in SHA matches the one we published, the deploy is live.
             */
            if (state.status === 'publishing' && state.publishedSha) {
              if (BUILD_SHA === state.publishedSha) {
                await store.finishPublish(state.publishedSha)
                state = await store.get()
              }
            }

            /**
             * Two ways a publish used to stay `publishing` forever (once a
             * build failed, and the screen sat on "Still publishing" with the
             * button disabled):
             *
             * 1. A NEWER build is live — a later publish, or `main` moved on
             *    GitHub. This Worker's SHA never equals the recorded one, yet
             *    everything published is serving. If it is the current tip of
             *    the production branch, the publish is done.
             * 2. The build FAILED. The old deployment keeps serving, so no SHA
             *    ever matches. Once the claim is stale, say so and release the
             *    button, instead of claiming it is still on its way.
             */
            if (state.status === 'publishing') {
              let productionSha: string | null = null
              try {
                productionSha = await branchSha(env, cfg(env).production)
              } catch {
                // Unknown is not "live"; fall through to the staleness check.
              }
              if (productionSha && BUILD_SHA === productionSha) {
                await store.finishPublish(productionSha)
                state = await store.get()
              } else if (state.startedAt && Date.now() - state.startedAt > STALE_PUBLISH_MS) {
                await store.failPublish(BUILD_DID_NOT_GO_LIVE)
                state = await store.get()
              }
            }

            return send(200, { ...state, ...pending, buildSha: BUILD_SHA })
          }

          if (req.method !== 'POST') return send(405, { error: 'Method not allowed' })

          // Claim first. A conditional UPDATE, so a double-clicked button or a
          // second open tab cannot start two publishes.
          if (!(await store.tryStartPublish())) {
            return send(409, { error: 'A publish is already in progress', status: 'publishing' })
          }

          try {
            const sha = await fastForward(env)
            // Deliberately NOT finishPublish here: the branch has moved but the
            // build has not run. Status stays `publishing` until a GET observes
            // the new deployment serving.
            await store.recordPublishedSha(sha)
            return send(200, { status: 'publishing', publishedSha: sha })
          } catch (err: any) {
            // Release the claim, keeping the reason for the UI.
            await store.failPublish(err?.message ?? 'Publish failed')
            return send(500, { status: 'failed', error: err?.message ?? 'Publish failed' })
          }
        } catch (err: any) {
          console.error('[tina-publish]', err?.message)
          return send(500, { error: err?.message ?? 'Publish failed' })
        }
      },
    },
  }
}

/**
 * Wraps a git provider so every content write also flags unpublished changes.
 *
 * A decorator rather than scattered `markDirty()` calls: every write path is
 * covered by construction, so a future route cannot forget to flag one and
 * leave the UI claiming everything is published.
 */
export function withDirtyTracking(gitProvider: any, env: Env) {
  const store = new PublishStateStore(env.DB)

  return {
    ...gitProvider,
    onPut: async (key: string, value: string) => {
      const result = await gitProvider.onPut(key, value)
      // After the write: a failed write must not be reported as pending.
      await store.markDirty()
      return result
    },
    onDelete: async (key: string) => {
      const result = await gitProvider.onDelete(key)
      await store.markDirty()
      return result
    },
  }
}
