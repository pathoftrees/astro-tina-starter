// @ts-check
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/**
 * The commit this bundle was built from.
 *
 * Baked in so the running Worker can tell whether it IS the deployment for a
 * given publish. The Worker answering a status request is the OLD deployment
 * until the new one goes live, at which point its SHA changes — which is
 * exactly the "the build finished" signal, with no extra request, no Cloudflare
 * API call and no additional token.
 *
 * Read from git rather than a Cloudflare-specific variable so it works
 * identically locally and in CI.
 */
const buildSha = (() => {
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
})()
import { defineConfig } from 'astro/config'
import cloudflare from '@astrojs/cloudflare'
import tina from '@tinacms/astro/integration'
import { tinaAdminDevRedirect } from '@tinacms/astro/vite'
import { tinaLocalMedia } from './lib/tina-cloudflare/media/dev-server.mjs'
import { styleCheck } from './scripts/style-check/integration.mjs'

/** Dev only: Tina's GraphQL server under `tinacms dev`. See the proxy below. */
const DEV_DATALAYER = 'http://localhost:4001/graphql'

export default defineConfig({
  // `static` rather than `server`, deliberately. Astro only runs Sharp image
  // optimisation on PRERENDERED pages; an on-demand page under the Cloudflare
  // adapter falls back to passthroughImageService() and ships the original
  // bytes. For a site whose visitors are mostly on phones, that is the single
  // worst regression available to us.
  //
  // `static` also fails safe: a page added later is prerendered by default,
  // whereas under `server` a forgotten `export const prerender = true` costs
  // image optimisation silently. Only /tina-island/[name] opts out.
  output: 'static',
  /**
   * Astro's dev toolbar is off: little use here, and its
   * audit fetches every image on the page, which showed up as phantom
   * duplicate requests while testing.
   */
  devToolbar: { enabled: false },
  adapter: cloudflare({
    /**
     * Build-time image optimisation, with NOTHING at runtime.
     *
     * The adapter defaults to a runtime image service: markup comes out as
     * `/_image?href=...&f=webp`, so every image request hits the Worker and
     * transforms on demand. That is dynamic infrastructure in the visitor path
     * — against a stated non-negotiable — and it bills through Cloudflare
     * Images.
     *
     * Per the adapter's own types: "transformAtBuild is true when the compound
     * config is used; this opts the user in to build-time image optimization.
     * The string form preserves runtime-only behavior." So the compound form is
     * required; `imageService: 'compile'` as a bare string would NOT do it.
     *
     *   build:   'compile'      → Sharp generates static variants at build
     *   runtime: 'passthrough'  → no on-demand transformation, ever
     */
    imageService: { build: 'compile', runtime: 'passthrough' },
  }),

  integrations: [tina(), styleCheck()],

  image: {
    // Generates srcset + sizes on every <Image>, including in Markdown.
    layout: 'constrained',
  },

  vite: {
    define: { __BUILD_SHA__: JSON.stringify(buildSha) },

    // Both dev-only. tinaLocalMedia serves /api/tina/media and /uploads/* from
    // the working tree, because the Worker routes behind them cannot load under
    // the dev runtime — see lib/tina-cloudflare/media/dev-server.mjs.
    plugins: [tinaAdminDevRedirect(), tinaLocalMedia()],

    server: {
      /**
       * Local admin talks to Tina's own datalayer, not to our Worker route.
       *
       * `tina/config.ts` points the admin at the relative '/api/tina/gql' and
       * that value must stay CONSTANT — branching it on a build flag shipped a
       * broken production admin twice, because `npm run build` sets
       * TINA_PUBLIC_IS_LOCAL=true. So the config keeps its one URL and the DEV
       * SERVER redirects it instead.
       *
       * It has to be redirected because the real route cannot load under the
       * dev Worker runtime at all: the Tina backend's import graph resolves to
       * a CJS `require("process/")`, which workerd's module runner refuses
       * ("an environment that doesn't expose the `require` function"). The
       * deployed Worker is bundled and unaffected.
       *
       * `tinacms dev` serves the same GraphQL API on 4001 against the working
       * tree, which is the local editing story anyway — edits land in
       * content/ as files, exactly as they do in production.
       *
       * server.proxy is ignored by `astro build`, so this cannot reach production.
       */
      /*
       * `localhost`, not a fixed loopback address. `tinacms dev` binds whichever
       * family `localhost` resolves to first, and that differs between machines
       * and can change on one (127.0.0.1, later ::1): a hard-coded 127.0.0.1 then
       * gets ECONNREFUSED and the editor shows no form. This proxy runs in Node,
       * which resolves `localhost` as Tina does and, since Node 20, tries both
       * families. (The build uses its own fallback in src/lib/tina-client.ts.)
       */
      proxy: {
        // target is the ORIGIN only; the path comes from rewrite. Giving the
        // target a path as well concatenates the two into /graphql/graphql.
        '/api/tina/gql': {
          target: new URL(
            process.env.TINA_LOCAL_DATALAYER_URL ?? DEV_DATALAYER
          ).origin,
          changeOrigin: true,
          rewrite: () =>
            new URL(
              process.env.TINA_LOCAL_DATALAYER_URL ?? DEV_DATALAYER
            ).pathname,
        },
      },
    },

    // `npm run build` sets VITE_CACHE_DIR to a directory of its own. Without the
    // split, a build run while the dev server is up rewrites the dep-optimiser
    // cache underneath it and dev starts 500ing.
    //
    // Spread rather than `cacheDir: process.env.VITE_CACHE_DIR`: Astro sets its
    // own cacheDir (core/create-vite.js) resolved against the project root, and
    // passing an explicit `undefined` overrides that with Vite's CWD-relative
    // default. The key has to be absent, not undefined.
    ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),

    resolve: {
      // These two aliases also live in wrangler.jsonc, which only covers
      // wrangler's own bundling. Astro builds the Worker with Vite, so the
      // same substitutions have to be declared here or the deployed bundle
      // reintroduces both failures.
      alias: {
        // Workers resolve the "browser" export condition by default, and
        // @tinacms/mdx's browser bundle touches `document` at module init.
        // fileURLToPath, not URL.pathname: this project's path contains
        // spaces, which .pathname percent-encodes into a path that does not
        // exist ("No such file or directory").
        '@tinacms/mdx': fileURLToPath(new URL('./node_modules/@tinacms/mdx/dist/index.js', import.meta.url)),
        // js-sha1 evals require('crypto') when it detects Node — which is
        // exactly what nodejs_compat causes.
        'js-sha1': fileURLToPath(new URL('./lib/tina-cloudflare/shims/js-sha1.js', import.meta.url)),
      },
    },
  },
})
