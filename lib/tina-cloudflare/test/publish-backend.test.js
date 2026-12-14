import test from 'tape'
import { publishRoute, withDirtyTracking } from '../publish/backend.ts'
import { PublishStateStore, STALE_PUBLISH_MS } from '../publish/state.ts'
import { D1Shim } from './d1-shim.js'

const ENV = () => ({
  DB: new D1Shim(':memory:'),
  GITHUB_OWNER: 'example-owner',
  GITHUB_REPO: 'example-site',
  GITHUB_BRANCH: 'content',
  GITHUB_PRODUCTION_BRANCH: 'main',
  GITHUB_PERSONAL_ACCESS_TOKEN: 'test-token',
})

/** Minimal Node-style res, plus the parsed body. */
const call = async (route, method, env) => {
  const chunks = []
  let status = 0
  const res = {
    set statusCode(v) { status = v },
    get statusCode() { return status },
    write: (c) => chunks.push(c),
    end: () => {},
  }
  await route.publish.handler({ method, url: '/api/tina/publish', headers: {} }, res)
  return { status, body: JSON.parse(chunks.join('') || '{}') }
}

/** Stubs global fetch with a route table; records what was sent. */
const stubGitHub = (handlers) => {
  const calls = []
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body })
    for (const [pattern, respond] of handlers) {
      if (String(url).includes(pattern)) return respond(init)
    }
    return new Response('not stubbed', { status: 404 })
  }
  return calls
}

const ok = (data) => () => Response.json(data)

test('the route is secure — media and content writes are not the only gated paths', (t) => {
  t.true(publishRoute(ENV()).publish.secure, 'publish requires a verified Access assertion')
  t.end()
})

test('GET reports state and exactly what would go live', async (t) => {
  const env = ENV()
  await new PublishStateStore(env.DB).markDirty()

  stubGitHub([
    ['/compare/', ok({ files: [{ filename: 'content/pages/home.md' }], ahead_by: 2, behind_by: 0 })],
  ])

  const { status, body } = await call(publishRoute(env), 'GET', env)
  t.is(status, 200)
  t.is(body.status, 'dirty')
  t.same(body.files, ['content/pages/home.md'], 'names the changed file for the per-page badge')
  t.is(body.commits, 2)
  t.false(body.diverged)
  t.end()
})

test('POST fast-forwards and records the published sha', async (t) => {
  const env = ENV()
  await new PublishStateStore(env.DB).markDirty()

  const calls = stubGitHub([
    ['/git/ref/heads/content', ok({ object: { sha: 'newsha123' } })],
    ['/git/refs/heads/main', ok({ object: { sha: 'newsha123' } })],
  ])

  const { status, body } = await call(publishRoute(env), 'POST', env)
  t.is(status, 200)
  t.is(body.publishedSha, 'newsha123')
  // Moving the branch is not finishing the publish — the build has not run yet.
  t.is((await new PublishStateStore(env.DB).get()).status, 'publishing')

  const patch = calls.find((c) => c.method === 'PATCH')
  t.ok(patch, 'updated the production ref')
  t.is(JSON.parse(patch.body).force, false, 'force:false — never rewrites what was live')
  t.end()
})

test('a second publish while one runs is refused', async (t) => {
  const env = ENV()
  await new PublishStateStore(env.DB).tryStartPublish()

  stubGitHub([['/git/ref/', ok({ object: { sha: 'x' } })]])

  const { status, body } = await call(publishRoute(env), 'POST', env)
  t.is(status, 409, 'conflict rather than a second concurrent publish')
  t.is(body.status, 'publishing')
  t.end()
})

test('a non-fast-forward fails with an actionable message', async (t) => {
  const env = ENV()
  await new PublishStateStore(env.DB).markDirty()

  stubGitHub([
    ['/git/ref/heads/content', ok({ object: { sha: 'abc' } })],
    ['/git/refs/heads/main', () => new Response('not a fast forward', { status: 422 })],
  ])

  const { status, body } = await call(publishRoute(env), 'POST', env)
  t.is(status, 500)
  t.match(body.error, /Not a fast-forward/, 'names the actual problem')
  t.match(body.error, /Merge main into content/, 'tells you how to fix it')

  const state = await new PublishStateStore(env.DB).get()
  t.is(state.status, 'failed', 'recorded as failed, not stuck publishing')
  t.match(state.error, /fast-forward/)
  t.end()
})

test('a failed publish can be retried', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()
  await store.tryStartPublish()
  await store.failPublish('boom')

  stubGitHub([
    ['/git/ref/heads/content', ok({ object: { sha: 'retry1' } })],
    ['/git/refs/heads/main', ok({})],
  ])

  const { status, body } = await call(publishRoute(env), 'POST', env)
  t.is(status, 200, 'retry allowed straight from failed')
  t.is(body.publishedSha, 'retry1')
  t.is(body.status, 'publishing', 'and waits for the build like any other publish')
  t.end()
})

test('divergence is reported before the button is pressed', async (t) => {
  const env = ENV()
  stubGitHub([['/compare/', ok({ files: [], ahead_by: 1, behind_by: 3 })]])

  const { body } = await call(publishRoute(env), 'GET', env)
  t.true(body.diverged, 'UI can warn that a fast-forward is impossible')
  t.end()
})

test('withDirtyTracking flags every write path by construction', async (t) => {
  const env = ENV()
  const seen = []
  const wrapped = withDirtyTracking(
    { onPut: async (k) => seen.push(['put', k]), onDelete: async (k) => seen.push(['del', k]) },
    env
  )

  await wrapped.onPut('content/pages/home.md', 'x')
  t.is((await new PublishStateStore(env.DB).get()).status, 'dirty', 'a save marks unpublished')

  await new PublishStateStore(env.DB).finishPublish('sha')
  await wrapped.onDelete('content/pages/old.md')
  t.is((await new PublishStateStore(env.DB).get()).status, 'dirty', 'a delete does too')

  t.same(seen, [['put', 'content/pages/home.md'], ['del', 'content/pages/old.md']],
    'the underlying provider still ran')
  t.end()
})

test('a failed branch comparison never looks like "nothing to publish"', async (t) => {
  const env = ENV()
  // GitHub unreachable / token wrong / repo renamed — any of these.
  stubGitHub([['/compare/', () => new Response('boom', { status: 500 })]])

  const { status, body } = await call(publishRoute(env), 'GET', env)
  t.is(status, 200, 'still answers')
  t.ok(body.checkFailed, 'reports that the check failed')
  t.match(body.checkFailed, /unknown/i, 'says the status is unknown, not that all is well')
  t.same(body.files, [], 'and does not invent a file list')
  t.end()
})

test('a successful comparison reports no failure', async (t) => {
  const env = ENV()
  stubGitHub([['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })]])
  const { body } = await call(publishRoute(env), 'GET', env)
  t.is(body.checkFailed, null)
  t.end()
})

test('a publish stays "publishing" until the new build is serving', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()

  stubGitHub([
    ['/git/ref/heads/content', ok({ object: { sha: 'sha-not-yet-deployed' } })],
    ['/git/refs/heads/main', ok({})],
    ['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })],
  ])

  const post = await call(publishRoute(env), 'POST', env)
  t.is(post.body.status, 'publishing', 'moving the branch is not finishing the publish')

  // The Worker answering is still the OLD deployment, so its baked SHA differs.
  const get = await call(publishRoute(env), 'GET', env)
  t.is(get.body.status, 'publishing', 'still publishing while the old build serves')
  t.is((await store.get()).publishedSha, 'sha-not-yet-deployed', 'target recorded')
  t.end()
})

test('the publish completes once the deployment matches', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()
  await store.tryStartPublish()
  // Simulate the new build being live: its baked SHA is what we published.
  await store.recordPublishedSha('unknown')

  stubGitHub([['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })]])

  const { body } = await call(publishRoute(env), 'GET', env)
  t.is(body.status, 'clean', 'deployment observed serving → publish complete')
  t.end()
})

test('a publish finishes when a newer build is live (main moved on)', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()
  await store.tryStartPublish()
  await store.recordPublishedSha('older-sha')

  // BUILD_SHA outside a Vite build is 'unknown', so the production tip is
  // stubbed as 'unknown' to stand for "the Worker answering is main's tip".
  stubGitHub([
    ['/git/ref/heads/main', ok({ object: { sha: 'unknown' } })],
    ['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })],
  ])

  const { body } = await call(publishRoute(env), 'GET', env)
  t.is(body.status, 'clean', 'the newer deployment includes what was published')
  t.end()
})

test('a publish whose build never goes live fails after the stale window', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()
  await store.tryStartPublish(Date.now() - STALE_PUBLISH_MS - 1000)
  await store.recordPublishedSha('sha-that-failed-to-build')

  stubGitHub([
    ['/git/ref/heads/main', ok({ object: { sha: 'sha-that-failed-to-build' } })],
    ['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })],
  ])

  const { body } = await call(publishRoute(env), 'GET', env)
  t.is(body.status, 'failed', 'not left on "still publishing" forever')
  t.match(body.error, /did not go live/, 'says what happened')
  t.match(body.error, /Nothing you saved is lost/, 'and that nothing is lost')
  t.end()
})

test('a recent publish still waiting for its build is left alone', async (t) => {
  const env = ENV()
  const store = new PublishStateStore(env.DB)
  await store.markDirty()
  await store.tryStartPublish()
  await store.recordPublishedSha('sha-building')

  stubGitHub([
    ['/git/ref/heads/main', ok({ object: { sha: 'sha-building' } })],
    ['/compare/', ok({ files: [], ahead_by: 0, behind_by: 0 })],
  ])

  const { body } = await call(publishRoute(env), 'GET', env)
  t.is(body.status, 'publishing', 'inside the window it is still on its way')
  t.end()
})
