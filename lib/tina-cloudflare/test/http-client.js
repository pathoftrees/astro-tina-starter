import test from 'tape'
import { D1HttpClient } from '../d1-level/http-client.js'
import { makeD1RestMock } from './d1-rest-mock.js'

const clientFor = (mock, over = {}) =>
  new D1HttpClient({
    accountId: 'acct-1',
    databaseId: 'db-1',
    token: 'secret-token',
    fetch: mock.fetch,
    endpoint: 'https://mock.invalid/query',
    ...over,
  })

test('builds the documented endpoint URL', (t) => {
  const c = new D1HttpClient({ accountId: 'A', databaseId: 'B', token: 'T' })
  t.is(
    c.endpoint,
    'https://api.cloudflare.com/client/v4/accounts/A/d1/database/B/query',
    'matches the API reference path'
  )
  t.end()
})

test('refuses to construct without credentials', (t) => {
  t.throws(() => new D1HttpClient({ databaseId: 'B', token: 'T' }), /accountId/)
  t.throws(() => new D1HttpClient({ accountId: 'A', token: 'T' }), /databaseId/)
  t.throws(() => new D1HttpClient({ accountId: 'A', databaseId: 'B' }), /token/)
  t.end()
})

test('sends the bearer token and JSON body', async (t) => {
  let seen
  const mock = makeD1RestMock()
  const spy = async (url, init) => {
    seen = { url, init }
    return mock.fetch(url, init)
  }
  const c = clientFor(mock, { fetch: spy })

  await c.prepare('CREATE TABLE IF NOT EXISTS kv (key TEXT UNIQUE, value TEXT)').run()

  t.is(seen.init.headers.authorization, 'Bearer secret-token', 'bearer token sent')
  t.is(seen.init.headers['content-type'], 'application/json')
  t.is(seen.init.method, 'POST')
  t.same(JSON.parse(seen.init.body).params, [], 'params always present')
  mock.close()
  t.end()
})

test('round-trips values through the REST envelope', async (t) => {
  const mock = makeD1RestMock()
  const c = clientFor(mock)

  await c.prepare('CREATE TABLE kv (key TEXT UNIQUE, value TEXT)').run()
  await c.prepare('INSERT INTO kv (key, value) VALUES (?, ?)').bind('a', '1').run()

  t.same(await c.prepare('SELECT value FROM kv WHERE key = ?').bind('a').first(), { value: '1' })
  t.is(await c.prepare('SELECT value FROM kv WHERE key = ?').bind('a').first('value'), '1')
  t.is(await c.prepare('SELECT value FROM kv WHERE key = ?').bind('zz').first(), null, 'miss is null')

  const all = await c.prepare('SELECT key, value FROM kv').all()
  t.same(all.results, [{ key: 'a', value: '1' }])
  mock.close()
  t.end()
})

test('bind() returns a new statement rather than mutating', async (t) => {
  const mock = makeD1RestMock()
  const c = clientFor(mock)
  const base = c.prepare('SELECT ? AS v')
  const one = base.bind('1')
  const two = base.bind('2')
  t.not(one, two, 'distinct statements')
  t.same(base.params, [], 'original untouched')
  mock.close()
  t.end()
})

test('batch uses the documented batch envelope, atomically', async (t) => {
  let body
  const mock = makeD1RestMock()
  const spy = async (url, init) => {
    body = JSON.parse(init.body)
    return mock.fetch(url, init)
  }
  const c = clientFor(mock, { fetch: spy })

  await c.prepare('CREATE TABLE kv (key TEXT UNIQUE, value TEXT)').run()
  const put = c.prepare('INSERT INTO kv (key, value) VALUES (?, ?)')
  await c.batch([put.bind('a', '1'), put.bind('b', '2')])

  t.ok(Array.isArray(body.batch), 'sends { batch: [...] }')
  t.is(body.batch.length, 2)
  const rows = await c.prepare('SELECT key FROM kv ORDER BY key').all()
  t.same(rows.results.map((r) => r.key), ['a', 'b'], 'both applied')
  mock.close()
  t.end()
})

test('retries on 429 then succeeds', async (t) => {
  const mock = makeD1RestMock()
  mock.state.failNext = 2
  mock.state.failStatus = 429
  const c = clientFor(mock, { maxRetries: 4 })

  await c.prepare('CREATE TABLE kv (key TEXT UNIQUE, value TEXT)').run()
  t.is(mock.state.calls, 3, 'two rate-limit responses then success')
  mock.close()
  t.end()
})

test('retries on 5xx', async (t) => {
  const mock = makeD1RestMock()
  mock.state.failNext = 1
  mock.state.failStatus = 503
  const c = clientFor(mock)

  await c.prepare('CREATE TABLE kv (key TEXT UNIQUE, value TEXT)').run()
  t.is(mock.state.calls, 2, 'retried once')
  mock.close()
  t.end()
})

test('does NOT retry a 4xx, and surfaces the API error message', async (t) => {
  const mock = makeD1RestMock()
  const c = clientFor(mock)

  try {
    // Invalid SQL → the mock returns success:false with a 400, as D1 does.
    await c.prepare('SELECT * FROM does_not_exist').all()
    t.fail('should have thrown')
  } catch (err) {
    t.match(err.message, /does_not_exist/, 'API error message surfaced')
    t.is(mock.state.calls, 1, 'not retried — retrying a bad query just burns rate limit')
  }
  mock.close()
  t.end()
})

test('gives up after maxRetries', async (t) => {
  const mock = makeD1RestMock()
  mock.state.failNext = 99
  const c = clientFor(mock, { maxRetries: 2 })

  try {
    await c.prepare('SELECT 1').all()
    t.fail('should have thrown')
  } catch (err) {
    t.is(mock.state.calls, 3, 'initial attempt plus two retries')
    t.match(err.message, /429/)
  }
  mock.close()
  t.end()
})
