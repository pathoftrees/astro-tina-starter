import test from 'tape'
import { fetchHandlerFor } from '../backend/fetch-to-node.js'

const post = (path, body) =>
  new Request(`https://demo.example${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-probe': 'yes' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

test('passes Tina the path, method, headers and PARSED body', async (t) => {
  let seen
  const handler = fetchHandlerFor(async (req, res) => {
    seen = req
    res.statusCode = 200
    res.write(JSON.stringify({ ok: true }))
    res.end()
  })

  await handler(post('/api/tina/gql?x=1', { query: '{ me }', variables: {} }))

  t.is(seen.url, '/api/tina/gql?x=1', 'path and search, not absolute URL')
  t.is(seen.method, 'POST')
  t.is(seen.headers['x-probe'], 'yes', 'headers readable by lowercase name')
  t.same(seen.body, { query: '{ me }', variables: {} }, 'body pre-parsed, as Tina requires')
  t.end()
})

test('accumulates multiple write() calls', async (t) => {
  const handler = fetchHandlerFor(async (req, res) => {
    res.write('{"a":')
    res.write('1}')
    res.end()
  })
  const response = await handler(post('/api/tina/gql', {}))
  t.same(await response.json(), { a: 1 }, 'chunks joined')
  t.end()
})

test('propagates the status code', async (t) => {
  const handler = fetchHandlerFor(async (req, res) => {
    res.statusCode = 401
    res.write(JSON.stringify({ error: 'Invalid Access assertion' }))
    res.end()
  })
  const response = await handler(post('/api/tina/gql', {}))
  t.is(response.status, 401, '401 preserved')
  t.end()
})

test('coerces an undefined statusCode to 500 rather than throwing', async (t) => {
  // Tina assigns res.statusCode = isAuth.errorCode; a provider that omits it
  // leaves this undefined, and `new Response(body, {status: undefined})` would
  // throw — turning a denial into a crash.
  const handler = fetchHandlerFor(async (req, res) => {
    res.statusCode = undefined
    res.write(JSON.stringify({ error: 'denied' }))
    res.end()
  })
  const response = await handler(post('/api/tina/gql', {}))
  t.is(response.status, 500, 'invalid status becomes 500, no throw')
  t.end()
})

test('rejects a malformed JSON body before Tina sees it', async (t) => {
  const handler = fetchHandlerFor(async () => {
    t.fail('handler should not run')
  })
  const request = new Request('https://demo.example/api/tina/gql', {
    method: 'POST',
    body: '{not json',
  })
  const response = await handler(request)
  t.is(response.status, 400)
  t.end()
})

test('does not hang when a handler returns without calling end()', async (t) => {
  const handler = fetchHandlerFor(async (req, res) => {
    res.statusCode = 204
    // deliberately no end()
  })
  const response = await Promise.race([
    handler(post('/api/tina/gql', {})),
    new Promise((_, reject) => setTimeout(() => reject(new Error('hung')), 1000)),
  ])
  t.is(response.status, 204, 'resolved from handler completion')
  t.end()
})

test('sends no body on GET', async (t) => {
  let seen
  const handler = fetchHandlerFor(async (req, res) => {
    seen = req
    res.end()
  })
  await handler(new Request('https://demo.example/api/tina/gql', { method: 'GET' }))
  t.is(seen.body, undefined, 'no body parsed for GET')
  t.end()
})
