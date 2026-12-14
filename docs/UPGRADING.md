# Upgrading dependencies

How to take a dependency update — above all a TinaCMS one — without breaking
the editor or the build. Written from what actually went wrong. The admin branding checks are in `docs/branch-model.md`.

**How often:** a few times a year is plenty. Ask your AI assistant to follow
this file. Docker Desktop must be running (the lockfile steps use it).

## Why this needs care

- The editor is **fragile in ways a build does not show.** One schema label of
  the wrong type crashed the whole admin ("Could not load the editor"), while
  `npm test` and `npm run build` both passed.
- Click-to-edit uses Tina's **`experimental_createIslandRoute`**
  (`@tinacms/astro`). An `experimental_` API may change or disappear in any
  release, including a minor one.
- `lib/tina-cloudflare/d1-level` implements **`abstract-level` 1.x**. A major
  bump of `abstract-level` changes the interface the D1 adapter is written
  against; it is a porting job, not an update.
- Three production failures came only from Cloudflare's Linux build (lockfile
  platform packages, the build datalayer's loopback address, a build flag
  inlined as `true`). A local build passing proves little on its own.

## Routine updates (patch and minor)

On `content`, with dev stopped:

1. `npm outdated` lists what has newer versions. `npm update` takes the patch
   and minor ones (it never jumps a major version).
2. `npm run lockfile` and `npm run check:lockfile`: the lockfile must be made
   on Linux, or Cloudflare's build fails.
3. `npm test`.
4. Stop dev, then `npm run build`. Read the `[whitelabel]` and
   `[probe-datalayer]` lines.
5. If `tinacms`, `@tinacms/*` or `astro` changed: do the **editor check** below.
6. Merge into `content`, push, publish, and confirm the live site and `/admin`.

## TinaCMS upgrades (any `tinacms`, `@tinacms/*` version change)

Everything in *Routine*, plus:

1. **Read the release notes** for every version crossed, for the CLI, `tinacms`
   and `@tinacms/astro`. Look for: island route or bridge changes, `experimental_`
   APIs, auth provider or backend changes, schema field changes, and the default
   `first: 50` on connections.
2. **White-label checks** (`docs/branch-model.md`, "After ANY tinacms version
   bump"): tab title, favicon, header logo, no newly visible Tina copy.
3. **Editor check, by clicking** (dev running, `/admin`):
   - open `/examples/` (it uses **every section**), the home page, a post, a team
     member, Site Settings and a location; each form must appear, **with Save
     disabled** until something is edited (a form that opens "changed" has a
     field whose loaded value differs from what the editor makes of it: read
     the form's `dirtyFields`; `core/fields.ts` `cleanRichText` fixed one
     such case);
   - click a heading, a list item's title (a numbered step, a link card, an FAQ
     question) and an image; each must open that exact field;
   - make an edit, save, and confirm the commit lands on `content`;
   - upload an image and confirm it previews;
   - open Publish and confirm it lists the change.
4. Deploy to production (publish), then repeat step 3 on the live admin. The
   island route runs on D1 there, not the local datalayer.
5. Confirm Access still covers the island route:
   `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/x-tina-preview+json' -d '{}' '<site>/tina-island/page?relativePath=home.md'`
   must print `302`.

A major version of `@tinacms/cli` or `tinacms`: do it on its own branch, in its
own session, with the release notes open. Never together with other majors.

## Majors of anything else

- `abstract-level`: read its UPGRADING notes, port `d1-level`, and run the
  conformance suite (`npm test`), which exists to catch exactly this.
- `astro`, `@astrojs/cloudflare`: re-verify
  `imageService: { build: 'compile', runtime: 'passthrough' }` still means
  build-time images (the built HTML has `/_astro/*.webp`, not `/_image?…`).
- `wrangler`: check that `wrangler.jsonc` still validates and that `vars` behaviour
  is unchanged.

## Proving nothing visible changed (style check)

For an `astro` major, a CSS refactor, or a template merge that should change no
visible styling. Dev only; nothing of it ships (`/__style-check` is injected
only by `astro dev`).

1. Before the change: dev running, open `/__style-check`, tag `before`, Record.
   It loads every page in `/sitemap.xml` at 1440px and 375px and saves each
   element's computed colours, borders, sizes, spacing and type to
   `.style-check/` (gitignored).
2. Make the change, restart dev if config changed, record `after`.
3. Compare `before` with `after`: it must say **0 differences**. Anything else
   lists the element and the property that moved.

Tested: three recordings of unchanged code gave 0 differences, and
moving one spacing token by a quarter of a pixel gave 544.

## Security advisories

- `npm audit fix` **without** `--force` is safe; run it, then `npm run lockfile`.
- If it fails with `No matching version found for tinacms@…`, TinaCMS is
  mid-release (it has happened: `@tinacms/app` asked for a `tinacms` not
  yet on npm). Update the other packages by name, `npm update wrangler undici …`,
  and retry later.
- **Never `npm audit fix --force`.** It "fixes" advisories by walking `tinacms`
  back to a 2023 release.
- What is left is usually inside TinaCMS's own packages. Ask: does it reach a
  visitor (the built pages in `dist/client`), the editor (behind sign-in), or
  only the build? Most land in the editor or the build.
