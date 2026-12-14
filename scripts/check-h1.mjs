#!/usr/bin/env node
/**
 * After the build: count h1 elements on every built page.
 * - 2 or more fails the build: only a code change can cause it.
 * - 0 warns: content can cause it, and a failed build is a failed Publish.
 *   (PageBody renders a visually hidden h1 from the title in that case, so 0
 *   here means a code path missed the fallback.)
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('dist/client')
const pages = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== 'admin' && name !== '_astro') walk(p) }
    else if (name === 'index.html' || name === '404.html') pages.push(p)
  }
}
walk(root)
if (pages.length === 0) { console.error('[check-h1] no pages found in dist/client'); process.exit(1) }

let failed = 0
for (const p of pages) {
  const n = (readFileSync(p, 'utf8').match(/<h1[\s>]/g) ?? []).length
  const rel = path.relative(root, p)
  if (n >= 2) { failed++; console.error(`[check-h1] FAIL ${rel}: ${n} h1 elements`) }
  else if (n === 0) console.warn(`[check-h1] warn ${rel}: no h1`)
}
console.log(`[check-h1] ${pages.length} pages checked, ${failed} with 2+ h1`)
process.exit(failed ? 1 : 0)
