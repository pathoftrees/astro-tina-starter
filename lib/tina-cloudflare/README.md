# tina-cloudflare

Everything needed to run **self-hosted TinaCMS entirely on Cloudflare** — D1 for
the content index, Cloudflare Access for authentication, Workers for the
backend. No TinaCloud, no MongoDB, no Vercel KV, no Auth.js, no per-seat fee,
and no vendor that can start charging in two years.

Kept self-contained deliberately: this is the part that transfers to another
site unchanged. Site-specific work lives in `src/`, `content/` and
`tina/config.ts`.

## Why this exists

Tina's supported self-hosting options are Vercel KV or MongoDB for the database
and Auth.js, Clerk or TinaCloud for auth — each of which is either infrastructure
to run or a vendor to depend on. None of them is Cloudflare. This module closes
that gap in about 700 lines.

## Modules

| Path | What it does |
|---|---|
| `d1-level/index.js` | `abstract-level` implementation over Cloudflare D1. Ported from Tina's own `sqlite-level`, which is better-sqlite3-backed and synchronous; D1 is async and has no cursor, so iterators page and re-query with a `key > lastKey` bound. |
| `d1-level/http-client.js` | The same D1 surface over the REST API, for CI indexing. `D1Level` only calls `prepare()` and `batch()`, so the transport swaps with no adapter change. |
| `auth/cloudflare-access.js` | Tina `BackendAuthProvider` that verifies the `Cf-Access-Jwt-Assertion` signature, `iss` and `aud` against Cloudflare's JWKS. |
| `backend/fetch-to-node.js` | Adapts Tina's Node-style `(req, res)` handler to the Fetch API. Implements exactly the seven members Tina touches, enumerated from source. |
| `backend/request-database.ts` | Builds the Tina database **per request** — see the gotcha below. |
| `media/backend.ts` | Repo-based media over GitHub's Contents API. Tina's own repo store throws `E_SELF_HOSTED_MEDIA` when self-hosting. |
| `media/client.ts` | The browser `MediaStore` that talks to it. Sends base64 in JSON, not multipart. |
| `media/dev-server.mjs` | Vite plugin serving `/api/tina/media` and `/uploads/*` from the working tree under `astro dev` — see gotcha 6. `apply: 'serve'`, so it cannot reach production. |
| `publish/state.ts`, `publish/backend.ts` | Publish state machine and the fast-forward route. |
| `shims/js-sha1.js` | Drop-in for `js-sha1`, which `eval`s `require('crypto')` under Workers. |

## Tests

```bash
npm test
```

**7,622 assertions.** The core of that is `abstract-level`'s *own* conformance
suite — the one its maintainers use to certify an implementation — run twice:
once over the Worker binding, once over HTTP. Same adapter, same 3,772
assertions, both transports.

That suite earned its keep immediately: it caught a range-bound precedence bug
inherited from `sqlite-level`, which tests `gt` before `gte` when
abstract-level's README specifies the opposite. Tina's own package fails 8 of
those official tests.

## Gotchas this module encodes

Each of these cost real time and none is documented upstream.

1. **`js-sha1` calls `eval`, and `nodejs_compat` is what triggers it.** The flag
   provides `process.versions.node`, so the library concludes it is in Node and
   evals `require('crypto')`, which Workers forbids. Its own opt-out is
   unreachable because Workers has no `window` to read the flag from.
2. **`@tinacms/mdx` resolves to its browser build**, which touches `document` at
   module init. Alias it to the node build — in **both** `wrangler.jsonc` and
   Vite, since Astro builds the Worker with Vite.
3. **`abstract-level` auto-opens on construction.** Building the database at
   module scope performs D1 binding I/O outside a request, which Workers
   refuses; every later query then fails with `Database is not open`, including
   deferred ones. Build it per request.
4. **Tina's auth check is a strict `=== false`.** A provider that throws, or
   returns an object without the property, is treated as **authorized**. Fail
   closed, always, and return `errorCode` — it is assigned straight to
   `res.statusCode`.
5. **`snapshots: false` is declared honestly.** A paged iterator has no
   consistent read view across pages; abstract-level defaults this to `true`.
6. **None of the Worker routes can load under `astro dev`.** The backend's
   module graph resolves to a CJS `require("process/")`, which workerd's dev
   module runner refuses — *"Calling `require` for \"process/\" in an
   environment that doesn't expose the `require` function"*. No package imports
   it literally; the dev runner synthesises it. The deployed Worker is bundled
   and unaffected, so this is a **dev-only** failure, and a confusing one
   because each route fails in a different disguise:

   | Route | Symptom in dev |
   |---|---|
   | `/api/tina/gql` | admin reports "validating your Tina schema", then `GetCollection failed: Unexpected token '<'` — it is Astro's HTML error page, not JSON |
   | `/tina-island/*` | `Island render failed`; the editing pane renders **no form fields** while the preview still shows outlines |
   | `/api/tina/media`, `/uploads/*` | broken thumbnails; uploads silently do nothing |

   All three are answered from the working tree in dev: the first by a
   `vite.server.proxy` to `tinacms dev`'s datalayer, the second by an
   import-guarded fallback in the island's `fetch`, the third by
   `media/dev-server.mjs`.
7. **No build-mode flag is a safe lever in this project.** Three separate
   production bugs came from this family: `authProvider` and
   `contentApiUrlOverride` branched on `TINA_PUBLIC_IS_LOCAL`, which
   `npm run build` sets to `true`; and an island branched on
   `import.meta.env.DEV`, which came out **inlined as `true`** under
   `tinacms build -c "astro build"`, eliminating the D1 path and shipping a
   `localhost:4001` URL to production. Decide at runtime — on hostname, or on
   whether an import resolves — and **read `dist/` to confirm** rather than
   trusting the flag.

## Reusing this for another site

Copy `lib/tina-cloudflare/` verbatim. Then per site:

- a D1 database (`wrangler d1 create <name>`)
- a Cloudflare Access application, and its AUD tag
- a fine-grained GitHub PAT, one repo, Contents: read/write
- `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `GITHUB_*` as Worker config/secrets

Nothing in here is specific to one site.

## Generate `package-lock.json` on Linux, not macOS

`npm ci` failed in Cloudflare's build container with:

```
npm ci can only install packages when your package.json and package-lock.json are in sync.
Missing: @emnapi/runtime@1.11.3 from lock file
Missing: @emnapi/core@1.11.3 from lock file
```

**Cause.** `@img/sharp-wasm32` depends on `@emnapi/runtime`. On macOS, npm
resolves sharp's native `darwin-arm64` binary and never installs the `wasm32`
variant, so its dependencies get no lockfile entry. On Linux that variant *is*
eligible, npm needs those packages, and `npm ci` refuses because the lock does
not describe them.

npm records every `@img/sharp-*` platform package, but **not the transitive
dependencies of variants it did not install**. A macOS-generated lockfile
therefore cannot satisfy `npm ci` on Linux — regenerating it on macOS does not
help, and makes it worse.

**Fix.** Generate the lockfile in a container matching the build platform:

```bash
docker run --rm --platform linux/amd64 -v "$PWD":/app -w /app node:24-slim \
  npm install --package-lock-only --no-audit --no-fund
```

Then verify it satisfies **both** platforms before committing:

```bash
docker run --rm --platform linux/amd64 -v "$PWD":/app -w /app node:24-slim \
  npm ci --dry-run          # Linux — the platform CI uses
npm ci --dry-run            # macOS — the platform you develop on
```

The resulting lock added exactly three packages and removed none.

**A documented habit was not enough.** This failed a second time, identically:
the Linux-generated lockfile was silently rewritten by a later
`npm install -D react react-dom` on macOS, which dropped the same entries again.
Knowing the trap does not prevent walking into it, because `npm install` gives
no indication it has broken anything.

So it is now enforced rather than remembered:

```bash
npm run lockfile        # regenerate correctly, in linux/amd64
npm run check:lockfile  # verify `npm ci` succeeds on linux/amd64
```

`npm test` runs `check:lockfile` first, so **any** verification catches a broken
lockfile before CI does. Verified the guard actually fails: run against a
macOS-generated lockfile it exits 1; against a correct one, 0.

**After any `npm install`, run `npm run lockfile`.** It is one word and it is
the only reliable fix.

Applies whenever development is on macOS and builds are on Linux.

### `better-sqlite3` is an optionalDependency on purpose

It backs the test suite only — it powers the D1 API shim the abstract-level
conformance suite runs against. Nothing in the **build** path touches it.

As a devDependency it broke `npm ci` in a minimal Linux image:

```
gyp ERR! Error: Could not find any Python installation to use
gyp ERR! cwd /app/node_modules/better-sqlite3
```

No prebuild matched, so it fell back to `node-gyp`, which needs Python — absent
from `node:24-slim`. A failed native compile in a devDependency fails the whole
install, and with it the deploy.

As an **optionalDependency**, npm warns and continues. Verified: `npm ci` exits
0 with zero errors in the same image that previously failed, while local tests
still run because the compile succeeds on a development machine.

The general rule: **a dependency that only the tests need should never be able
to break a deploy.**
