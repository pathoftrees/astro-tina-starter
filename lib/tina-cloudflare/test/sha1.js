/** Proves the js-sha1 shim is byte-identical to node:crypto's SHA-1. */
import test from 'tape'
import crypto from 'node:crypto'
import sha from '../shims/js-sha1.js'

const cases = [
  '',
  'a',
  'abc',
  'content/pages/home.md',
  'team/jane-citizen',
  'Suburbia',
  '日本語テスト',
  'emoji 🌿 leaf',
  'x'.repeat(1000),
  'Jane Citizen — B Arts (Hons)',
]

test('js-sha1 shim matches node:crypto', (t) => {
  for (const c of cases) {
    t.is(
      sha.hex(c),
      crypto.createHash('sha1').update(c, 'utf8').digest('hex'),
      `hex(${JSON.stringify(c.slice(0, 24))})`
    )
  }
  t.is(sha('abc'), sha.hex('abc'), 'callable as a bare function like js-sha1')
  t.is(sha.hex('abc'), 'a9993e364706816aba3e25717850c26c9cd0d89d', 'known vector')
  t.end()
})
