/**
 * Runs the OFFICIAL abstract-level v1 conformance suite against D1Level.
 *
 * This is the point of the exercise: rather than trusting hand-written tests of
 * my own port, run the same suite the abstract-level maintainers use to certify
 * an implementation. A pass here means D1Level satisfies the contract Tina's
 * @tinacms/graphql expects of a database adapter.
 */
import test from 'tape'
import suite from 'abstract-level/test/index.js'
import { D1Level } from '../d1-level/index.js'
import { D1Shim } from './d1-shim.js'

const open = []

suite({
  test,
  factory(options) {
    // Each factory call gets an isolated in-memory database, as the suite
    // assumes a fresh store per test.
    const shim = new D1Shim(':memory:')
    open.push(shim)
    return new D1Level({ db: shim, ...options })
  },
})

test('cleanup', (t) => {
  for (const shim of open) {
    try {
      shim.close()
    } catch {}
  }
  t.end()
})
