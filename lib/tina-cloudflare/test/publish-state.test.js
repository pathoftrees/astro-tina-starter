import test from 'tape'
import { PublishStateStore, STALE_PUBLISH_MS } from '../publish/state.ts'
import { D1Shim } from './d1-shim.js'

const store = () => new PublishStateStore(new D1Shim(':memory:'))

test('starts clean', async (t) => {
  const s = store()
  const state = await s.get()
  t.is(state.status, 'clean')
  t.is(state.error, null)
  t.end()
})

test('a save marks changes unpublished', async (t) => {
  const s = store()
  await s.markDirty()
  t.is((await s.get()).status, 'dirty')
  t.end()
})

test('a save DURING a publish leaves it publishing, then stays dirty after', async (t) => {
  const s = store()
  await s.markDirty()
  t.true(await s.tryStartPublish(), 'publish claimed')

  // A save lands while the publish is in flight.
  await s.markDirty()
  t.is((await s.get()).status, 'publishing', 'does not clobber the in-flight publish')

  // That save is NOT in the commit being published, so once the publish
  // finishes the site is still behind. finishPublish only clears the state it
  // claimed; the next save re-dirties.
  await s.finishPublish('abc123')
  t.is((await s.get()).status, 'clean')
  await s.markDirty()
  t.is((await s.get()).status, 'dirty', 'later save shows as unpublished again')
  t.end()
})

test('prevents a double publish', async (t) => {
  const s = store()
  await s.markDirty()

  t.true(await s.tryStartPublish(), 'first claim wins')
  t.false(await s.tryStartPublish(), 'second claim refused')
  t.false(await s.tryStartPublish(), 'and stays refused')
  t.end()
})

test('two concurrent claims: exactly one wins', async (t) => {
  const s = store()
  await s.markDirty()

  const results = await Promise.all([
    s.tryStartPublish(),
    s.tryStartPublish(),
    s.tryStartPublish(),
  ])
  t.is(results.filter(Boolean).length, 1, 'exactly one of three concurrent claims succeeded')
  t.end()
})

test('a stale publish can be taken over', async (t) => {
  const s = store()
  await s.markDirty()

  const longAgo = Date.now() - STALE_PUBLISH_MS - 1000
  t.true(await s.tryStartPublish(longAgo), 'claimed in the distant past')
  t.false(await s.tryStartPublish(longAgo + 1), 'still held while fresh')
  t.true(await s.tryStartPublish(), 'a stale claim can be taken over, so the button never dies')
  t.end()
})

test('success records the published sha', async (t) => {
  const s = store()
  await s.markDirty()
  await s.tryStartPublish()
  await s.finishPublish('deadbeef')

  const state = await s.get()
  t.is(state.status, 'clean')
  t.is(state.publishedSha, 'deadbeef')
  t.is(state.startedAt, null)
  t.end()
})

test('failure is recorded and recoverable', async (t) => {
  const s = store()
  await s.markDirty()
  await s.tryStartPublish()
  await s.failPublish('GitHub returned 422: not a fast-forward')

  const state = await s.get()
  t.is(state.status, 'failed')
  t.match(state.error, /not a fast-forward/)

  t.true(await s.tryStartPublish(), 'can retry after a failure')
  t.end()
})

test('a long error is truncated before it reaches the UI', async (t) => {
  const s = store()
  await s.tryStartPublish()
  await s.failPublish('x'.repeat(5000))
  t.true((await s.get()).error.length <= 500)
  t.end()
})

test('finishPublish only clears a publish it claimed', async (t) => {
  const s = store()
  await s.markDirty()
  // No claim taken — a stray completion must not mark dirty work as clean.
  await s.finishPublish('abc')
  t.is((await s.get()).status, 'dirty', 'unclaimed completion ignored')
  t.end()
})
