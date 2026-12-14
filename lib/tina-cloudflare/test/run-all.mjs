/** Runs every suite in lib/tina-cloudflare and reports a single total. */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const suites = [
  'conformance.js',
  'conformance-http.js',
  'http-client.js',
  'sha1.js',
  'cloudflare-access.test.js',
  'fetch-to-node.test.js',
  'publish-state.test.js',
  'publish-backend.test.js',
]

let pass = 0
let fail = 0

for (const suite of suites) {
  const out = execFileSync('node', [path.join(here, suite)], { encoding: 'utf8' })
  const p = Number(out.match(/^# pass\s+(\d+)/m)?.[1] ?? 0)
  const f = Number(out.match(/^# fail\s+(\d+)/m)?.[1] ?? 0)
  pass += p
  fail += f
  console.log(`${f ? '✗' : '✓'} ${suite.padEnd(28)} ${p} passed${f ? `, ${f} FAILED` : ''}`)
}

console.log(`\n${fail ? '✗' : '✓'} ${pass} assertions passed${fail ? `, ${fail} failed` : ''}`)
process.exit(fail ? 1 : 0)
