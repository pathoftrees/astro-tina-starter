#!/usr/bin/env node
/**
 * After a build: every page must link exactly one stylesheet.
 *
 * Every installed item's CSS loads on every page by design (one cached file).
 * Vite gives CSS that only one route uses a file of its own, so a second
 * page entry that imports less than the catch-all route (the sitemap did
 * once, the 404 page another time) silently adds a second stylesheet to
 * every page: an extra request, and twice it was only spotted by diffing
 * <head>. This fails the build instead. Fix: import what the catch-all
 * imports (see src/pages/404.astro), or keep .astro out of the endpoint.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = 'dist/client'
if (!existsSync(root)) { console.error('[check-css] no dist/client: build first'); process.exit(1) }
const pages = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== 'admin') walk(p) }
    else if (name === 'index.html' || name === '404.html') pages.push(p)
  }
}
walk(root)
const bad = pages
  .map((p) => [p, (readFileSync(p, 'utf8').match(/<link[^>]+rel="stylesheet"[^>]*>/g) ?? []).length])
  .filter(([, n]) => n !== 1)
if (!pages.length) { console.error('[check-css] no pages found'); process.exit(1) }
if (bad.length) {
  console.error(`[check-css] ${bad.length} of ${pages.length} pages do not link exactly one stylesheet:`)
  for (const [p, n] of bad.slice(0, 5)) console.error(`  ${p}: ${n}`)
  process.exit(1)
}
console.log(`[check-css] ${pages.length} pages, one stylesheet each`)
