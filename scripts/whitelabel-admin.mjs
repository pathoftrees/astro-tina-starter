/**
 * Replaces TinaCMS branding in the generated admin with the site's own.
 *
 * WHY: most site owners do not have a frame for "open source" — an unfamiliar logo
 * reads as someone else's product, not as reassurance. The editor should look
 * like it belongs to them.
 *
 * WHAT IT TOUCHES (all in the generated `public/admin`, never Tina's source):
 *   1. <title>                  — the browser tab
 *   2. the favicon SVG file     — hashed filename, found by glob and overwritten
 *   3. the header logo          — hidden by CSS and repainted with ours
 *
 * THE LOGO SELECTOR IS CONTENT-BASED, NOT STRUCTURAL.
 * Tina's llama is an inline SVG with no class or id. Rather than target it by
 * position in the DOM — which breaks on any layout change — we match the SVG
 * that *contains the llama's own path data*, which appears exactly once in the
 * bundle. A restructured header keeps working; only a redrawn logo breaks it,
 * and that is both rarer and obvious the moment you open the admin.
 *
 * ⚠️ UPGRADE CHECK — see docs/branch-model.md and the note in package.json.
 * After ANY tinacms version bump: open /admin and confirm the title, favicon
 * and logo are still the site's own. If the llama reappears, its path data
 * changed; re-run the check below to find the new prefix.
 *
 *   grep -oE 'M1[0-9]\.[0-9]{4} 1[0-9]\.[0-9]{4}' public/admin/assets/index-*.js | sort | uniq -c
 *
 * Failure is deliberately LOUD: a missing admin build or favicon exits non-zero
 * rather than shipping Tina branding to the editor unnoticed.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ADMIN = 'public/admin'
const LLAMA_PATH_PREFIX = 'M18.6466 14.5553'
// The wide nav wordmark (llama + "tinacms" text). The only wide viewBox in the
// bundle, so an attribute selector identifies it without touching structure.
const WORDMARK_VIEWBOX = '0 0 1020 254'
// The "TinaCMS v3.13.0 / v3.14.0 published N minutes ago" line. This class
// combination occurs exactly once, so it is safe to target. Hidden rather than
// rewritten: an owner has no use for a version number, and upgrade awareness
// belongs with whoever maintains the site, not in the editor.
const VERSION_LINE_CLASSES = '.text-xs.mb-3.mt-4.text-gray-500'

const fail = (msg) => {
  console.error(`[whitelabel] ${msg}`)
  process.exit(1)
}

if (!existsSync(`${ADMIN}/index.html`)) {
  fail(`${ADMIN}/index.html not found — run this after \`tinacms build\`.`)
}

const brand = JSON.parse(readFileSync('brand/brand.json', 'utf8'))
const logo = readFileSync(brand.logo, 'utf8')
// Falls back to the square mark if no wordmark is supplied.
const wordmark = readFileSync(brand.wordmark ?? brand.logo, 'utf8')
const favicon = readFileSync(brand.favicon, 'utf8')

// --- 1 & 3: the HTML ---------------------------------------------------------
let html = readFileSync(`${ADMIN}/index.html`, 'utf8')

if (!html.includes('<title>')) fail('no <title> in the admin HTML')
html = html.replace(/<title>[^<]*<\/title>/, `<title>${brand.adminTitle}</title>`)

// Inline data URI so the logo needs no extra request and no asset-path juggling.
const uri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
const logoDataUri = uri(logo)
const wordmarkDataUri = uri(wordmark)

const style = `
    <style id="whitelabel">
      /* Brand mark override. */
      svg:has(> path[d^="${LLAMA_PATH_PREFIX}"]) > path { display: none; }
      svg:has(> path[d^="${LLAMA_PATH_PREFIX}"]) {
        background: url("${logoDataUri}") center / contain no-repeat;
      }
      svg[viewBox="${WORDMARK_VIEWBOX}"] > * { display: none; }
      svg[viewBox="${WORDMARK_VIEWBOX}"] {
        background: url("${wordmarkDataUri}") left center / contain no-repeat;
      }
      ${VERSION_LINE_CLASSES} { display: none !important; }
    </style>
  </head>`

if (html.includes('id="whitelabel"')) fail('already white-labelled — is the build output stale?')
html = html.replace('</head>', style)

// --- 4: the asset-load failure message ---------------------------------------
// This is the one piece of Tina copy an owner can actually SEE — it renders in
// the page when the admin's JS fails to load, which is precisely the moment
// someone is already worried. Left alone it reads as a broken third-party
// product and points at tina.io.
const FAILURE_REPLACEMENTS = [
  [/Failed loading TinaCMS assets/g, 'Could not load the editor'],
  [
    /Your TinaCMS configuration may be misconfigured, and we could not load\\?\s*the assets for this page\./g,
    'The editor could not be loaded.',
  ],
  [
    /Please visit <a href="https:\/\/tina\.io[^"]*">this doc<\/a> for help\./g,
    'Please refresh the page. If it keeps happening, contact your developer.',
  ],
]
for (const [pattern, replacement] of FAILURE_REPLACEMENTS) {
  html = html.replace(pattern, replacement)
}

writeFileSync(`${ADMIN}/index.html`, html)

// --- 2: the favicon ----------------------------------------------------------
const assets = join(ADMIN, 'assets')
const favicons = readdirSync(assets).filter((f) => /^favicon-.*\.svg$/.test(f))
if (favicons.length === 0) fail('no favicon-*.svg found in the admin assets')
for (const f of favicons) writeFileSync(join(assets, f), favicon)

// --- report ------------------------------------------------------------------
// Read the bundle index.html ACTUALLY loads, not the first alphabetical match.
// `public/admin/assets` accumulates bundles across builds, and picking the wrong
// one made this check report the branding as broken when it was fine — a false
// alarm is as bad as a missed one, because it trains you to ignore the output.
const referenced = html.match(/\/admin\/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1]
const bundle = referenced ?? readdirSync(assets).find((f) => /^index-.*\.js$/.test(f))
const stillThere = bundle
  ? readFileSync(join(assets, bundle), 'utf8').includes(LLAMA_PATH_PREFIX)
  : false

console.log(`[whitelabel] title    → ${brand.adminTitle}`)
console.log(`[whitelabel] favicon  → ${favicons.join(', ')}`)
const bundleText = bundle ? readFileSync(join(assets, bundle), 'utf8') : ''
const check = (label, present) =>
  console.log(
    present
      ? `[whitelabel] ${label} → overridden`
      : `[whitelabel] ${label} → ⚠️  NOT FOUND; Tina may have changed it. Verify /admin.`
  )
check('logo    ', stillThere)
check('wordmark', bundleText.includes(WORDMARK_VIEWBOX))
check('version ', bundleText.includes('text-xs mb-3 mt-4 text-gray-500'))
