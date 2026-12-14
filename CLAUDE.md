# Instructions for the AI assistant working on this site

You are helping the **owner of this website**, who does not write code. They
edit words and photos themselves in the editor at `/admin`. They come to you
for setup, changes to design or structure, fixing problems, and updates.

Read this whole file before changing anything. Every rule here cost real time
once.

## How to work with the owner

- **Explain in plain words**, without jargon, and say what you are about to do
  before doing it. Show them where to click on websites (GitHub, Cloudflare);
  you run the terminal commands.
- **Ask before anything hard to undo:** deleting content, rewriting history,
  changing Cloudflare or GitHub settings, publishing, removing `noindex`.
- **Never ask the owner to paste a password, token or key into the chat.**
  Tokens go straight from the website that shows them into the command that
  stores them (`npx wrangler secret put ...` prompts for the value), or into
  Cloudflare's dashboard.
- **Never invent facts about the business:** prices, qualifications, claims
  about results, opening hours, team members. Use the owner's own words; if
  something is missing, ask. Some trades are regulated in what they may
  advertise (health, legal, finance); ask the owner if theirs is.
- **Never guess about a technical detail.** Look it up (official docs, then
  the source in `node_modules`), try it in isolation, or ask. If you notice
  yourself writing "should" or "probably" about how something works, check it.
- **Say plainly what you verified and how, and what you did not.**
- When something does not work after two or three attempts, stop, tell the
  owner what is happening, what you have ruled out and what is unexplained.

## What this site is

- **Astro**, static output: every page is built ahead of time into files.
- **TinaCMS, self-hosted** (no Tina Cloud) for editing. Its back end runs in
  the same Cloudflare Worker as the site, and keeps its index in **Cloudflare
  D1** through a custom adapter in `lib/tina-cloudflare/` (tested by its own
  conformance suite in `npm test`).
- **Cloudflare Access** protects the editor; the back end also verifies
  Access's signed token itself (`lib/tina-cloudflare/auth/`).
- **GitHub** holds everything. The editor commits to the `content` branch
  through a fine-grained token stored as a Worker secret.
- **Cloudflare Workers Builds** builds and deploys `main` on every publish.

Read `docs/SETUP.md` for how it is wired, and `docs/branch-model.md` before
any git work.

## Rules that must not be broken

- **The public site is 100% static.** No visitor request may touch D1, the
  Tina back end or Access. Raise anything that would change that with the
  owner before doing it (a contact form that stores messages would, for
  example).
- **Click-to-edit is the product.** The owner edits by clicking on the page.
  A change that leaves something visible but not clickable in the editor is a
  bug.
- **`/admin`, `/admin/*`, `/api/tina`, `/api/tina/*` and `/tina-island/*`**
  must all be behind Cloudflare Access. `/tina-island/*` serves unpublished
  edits. Tina's auth check is `=== false`, so the provider must fail closed.
- **`noindex` stays on** (the meta tag in `src/layouts/Base.astro` and the
  header in `public/_headers`) until the owner decides to launch. Remove both
  in one commit of their own.
- **The owner owns everything.** Do not add a paid service, a tracking
  script or a third-party dependency without telling the owner what it costs,
  what it sees and why, and getting a yes.

## Git

- **`content` is where all work is committed.** `main` is production and
  moves **only by fast-forward from `content`**: the editor's Publish button,
  or `git push origin content:main`. Never commit to `main`, never force-push,
  never merge into `main` on GitHub. If `main` gains a commit `content` lacks,
  Publish breaks.
- Run `git branch --show-current` before every commit.
- Commit with the paths named: `git commit -m "..." -- <paths>`. For new
  files: `git add <new files> && git commit -m "..." -- <all paths>`. Never
  `git add -A` or `git add .`.
- The editor commits to `content` too. Run `git pull` before you start work,
  and push soon after committing, so you and the editor do not diverge.
- Publish yourself (`git push origin content:main`) only when the owner asks.

## Checking your work

- **Build with the dev server stopped:** `npm run build`. Dev and build share
  ports (4321, 4001, 9000); a running dev server can make a broken build pass.
  The build itself fails on two h1s on a page or a second stylesheet.
- **`npm test`** needs **Docker Desktop running** (it checks the lockfile on
  Linux), then runs the section registry check, the deploy-guard test and the
  database adapter's tests.
- **Test editor changes by clicking in the editor** (`npm run dev`, then
  `/admin`): the form appears, clicking each changed thing in the preview
  selects its field, and the form opens with **Save disabled** until
  something is edited. A build and tests can pass while the editor is broken.
- **Read what ships:** look in `dist/` and `curl` the live site rather than
  trusting configuration.
- For a bug fix, show it failing before the fix and passing after.
- After a publish, wait about five minutes before checking the live site;
  until then you may see a mix of old and new.

## Traps (each one has bitten)

| Trap | What happens / what to do |
|---|---|
| `wrangler.jsonc` `vars` | Overwrite the Cloudflare dashboard on every deploy. Change them in the file |
| `GITHUB_BRANCH` | Keys the editor's index in D1. Must be `content` in `wrangler.jsonc` and in the Workers Builds variables, or the editor says `GraphQL schema not found` |
| Workers Builds production branch | Must be `main`. With `content`, every Save goes live |
| Lockfile made on a Mac | `npm ci` fails on Cloudflare's Linux builder (`Missing: @emnapi/...`). After any `npm install`, run `npm run lockfile` (Docker) |
| `npm audit fix --force` | Never. It "fixes" advisories by downgrading TinaCMS years back. Plain `npm audit fix` is safe; then `npm run lockfile` |
| Build-mode flags | Never branch on `TINA_PUBLIC_IS_LOCAL` or `import.meta.env.DEV` in code that ships: the local branch is the one that ships. Decide at runtime |
| Tina's build datalayer | Binds `127.0.0.1` on a Mac and `::1` on Cloudflare's builder. `src/lib/tina-client.ts` tries both; never hard-code one |
| Tina queries | Return 50 results by default. Page with `after` until `hasNextPage` is false (`src/lib/data.ts` does) |
| List row labels (`ui.itemProps`) | Must be plain strings. A rich-text object crashes the whole editor ("Could not load the editor") |
| Repeated items | Each needs its own `data-tina-field` (title, text, image), or clicking it selects nothing |
| Editor preview errors | The island route swallows exceptions ("Island render failed"). Reproduce in `npm run dev` to see the real error |
| Images | Uploads live in `src/assets/uploads`, never `public/` (Astro does not process `public/`). Keep `imageService: { build: 'compile', runtime: 'passthrough' }` in `astro.config.mjs`; the string form resizes images at request time |
| `sizes` on `<img>` | Allows `calc()` but not `var()` or `%` |
| SESSION KV | Its id must be pinned in `wrangler.jsonc`, or each deploy creates a new one |
| `workers.dev` address | Access cannot protect it. Keep `workers_dev: false` |
| Index token | Cloudflare's own build token cannot write to D1. The build reads `TINA_D1_TOKEN` (a D1-only token, a build secret) |
| Concurrent builds | `scripts/deploy-if-current.sh` skips a deploy if `main` has moved on (it compares with `WORKERS_CI_BRANCH`). Its test is in `npm test` |
| Redirects | `public/_redirects` matches addresses exactly: write each rule with and without the final `/`, and always state `301` |
| An empty rich-text field | Used to make forms open "changed". `src/blocks/core/fields.ts` (`cleanRichText`) prevents it; keep it on every rich-text field |
| Tina upgrades | Follow `docs/UPGRADING.md`, including the click-through. A Tina release once broke the editor while build and tests passed |

## How the code is organised

- **Sections and parts** live in `src/blocks/<name>/`: `item.ts` (what kind
  it is), `schema.ts` (its fields in the editor), the `.astro` component, and
  a `README.md`. `src/blocks/installed.json` lists which are on.
- **Six registry files** (`src/blocks/registry.*.ts`) are generated from
  `installed.json`. After changing `installed.json` or an `item.ts`, run
  `node scripts/block.mjs regen`. `npm test` fails if they are stale.
- **`src/blocks/core/`** is shared machinery: fields, editor settings,
  structured data, h1 rules, artwork slots.
- **To add a new kind of section:** copy the closest existing one to a new
  folder, rename its `name` in `item.ts` and `schema.ts`, add it to
  `installed.json`, run `regen`, then build and click it in the editor.
  To remove one: `npm run block remove <name>` (refused while content or
  another section uses it). `block add`, `update`, `status` and `push` need a
  library of sections, which this starter does not include.
- **Editor wording:** `site.config.json` → `editor` renames background
  colours, renames sections and fields, hides fields and narrows options per
  section. The format is at the top of `src/blocks/core/editor.ts`. A typo
  fails the build.
- **Design:** colours, type and spacing in `src/styles/tokens.css`; fonts in
  `src/assets/fonts` and `src/styles/fonts.css`; decorative artwork by slot
  in `src/assets/shapes/index.ts` (empty in this starter). See
  `docs/CUSTOMISING.md`.
- **Content** is Markdown and JSON in `content/`. Prefer the owner editing it
  in the editor; if you edit it directly, keep the same shape, then check the
  page opens in the editor without errors.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local site at http://localhost:4321, editor at `/admin` (saves to local files, no sign-in) |
| `npm run build` | Build with dev stopped; includes the h1 and stylesheet checks |
| `npm test` | Lockfile (needs Docker), registries, deploy guard, database adapter |
| `npm run lockfile` | Regenerate `package-lock.json` on Linux (needs Docker) |
| `npm run deploy` | Deploy from this computer (setup only; normally Publish does it) |
| `node scripts/block.mjs regen` | Rewrite the section registries |
| `node scripts/make-static-map.mjs "<address>" <slug>` | A map image from OpenStreetMap for a location (set `MAP_CONTACT_EMAIL` first) |
