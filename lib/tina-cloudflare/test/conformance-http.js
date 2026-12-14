/**
 * The official abstract-level conformance suite, run through D1HttpClient
 * against a mock D1 REST endpoint.
 *
 * The binding path already passes this suite. Running it again over HTTP proves
 * the CI indexing transport behaves identically — same adapter, same 3772
 * assertions, different wire.
 */
import test from 'tape'
import suite from 'abstract-level/test/index.js'
import { D1Level } from '../d1-level/index.js'
import { D1HttpClient } from '../d1-level/http-client.js'
import { makeD1RestMock } from './d1-rest-mock.js'

const open = []

suite({
  test,
  factory(options) {
    const mock = makeD1RestMock(':memory:')
    open.push(mock)
    const client = new D1HttpClient({
      accountId: 'acct',
      databaseId: 'db',
      token: 'test-token',
      fetch: mock.fetch,
      endpoint: 'https://mock.invalid/query',
    })
    return new D1Level({ db: client, ...options })
  },
})

test('cleanup', (t) => {
  for (const m of open) {
    try { m.close() } catch {}
  }
  t.end()
})
