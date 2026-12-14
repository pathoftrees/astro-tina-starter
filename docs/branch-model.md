# Branch model: `content` and `main`

## The model

| Branch | Role |
|---|---|
| **`content`** | TinaCMS commits here — one commit per save. **No builds.** |
| **`main`** | The production branch. Nothing pushes to it except Publish. |
| **Publish** | Fast-forwards `main` to `content`. One push, one build, one deploy. |

Git remains the single source of truth. Nothing is held in a draft store
outside git; `content` *is* the draft, and it is ordinary commits.

## Why, in order of importance

**It is the only way to control deploys.** Cloudflare cannot disable automatic
builds on the production branch — *"Every push event made to this branch will
trigger a build"*, with no opt-out. Moving Tina off that branch is what makes
one-build-per-publish possible.

**It fixes a correctness bug, not just noise.** Three TinaCMS commits in quick
succession produced three concurrent Workers Builds. Cloudflare skips superseded
builds only while they are *queued*, not once running, so whichever finishes
last wins the deploy — and if that is the oldest, the site silently reverts.

**`main` becomes a record of what was actually live.** Every commit on `main`
was live at some point, and each fast-forward shows exactly which batch of
`content` commits went out together, and when.

**It gives the owner a mental model that fits.** "Saved — press Publish when
you're ready" is far more reassuring to someone nervous about breaking their
site than every keystroke going straight out.

---

## ⚠️ Maintenance rule: never commit directly to `main`

**All work — content, code, fixes, dependency bumps — goes to `content` and
reaches `main` only by fast-forward.**

If anything lands on `main` that is not on `content`, the branches diverge and
**the fast-forward fails**. Publish then breaks, with an error the owner sees
and cannot fix.

That includes:

- Developer commits during maintenance on a live site
- Hotfixes made "just this once" straight to `main`
- Anything merged via the GitHub UI targeting `main`
- Dependabot or similar, if it ever opens PRs against `main`

If `main` and `content` do diverge, recover by bringing `main`'s commits back
onto `content` first (`git checkout content && git merge main`), then publish.
Publish must never force-push: `main` is the record of what was live, and
rewriting it destroys exactly the traceability this model exists to provide.

---

## ⚠️ `wrangler.jsonc` vars OVERWRITE the dashboard

Anything under `vars` in `wrangler.jsonc` is pushed on every deploy and replaces
whatever is set in the Cloudflare dashboard. **The file is the source of truth;
a dashboard edit is silently reverted by the next deploy.**

This cost a real failure: `GITHUB_BRANCH` was left at `"main"` in the file after
adopting the content/main model. It was corrected in the dashboard, the next
deploy reverted it, and TinaCMS went on committing straight to production —
bypassing publishing entirely. The Publish screen reported *"everything is
published"* throughout, because the changes really were on `main`.

**Change Worker vars in `wrangler.jsonc`, not the dashboard.**

## ⚠️ `GITHUB_BRANCH` keys the D1 index namespace

Tina namespaces its D1 index by branch. Every place that reads or writes that
index must agree on the value, or indexing writes one namespace while the admin
reads another — and the only symptom is `GraphQL schema not found`, with nothing
obviously misconfigured.

Set `GITHUB_BRANCH=content` in **both** places:

| Where | Why |
|---|---|
| `wrangler.jsonc` `vars` (they overwrite the dashboard) | the admin backend reads and writes the index |
| Workers Builds **build variables** | CI indexing writes the index |
| — | defaults are `'content'` everywhere, so an omission at least stays consistent |

`GITHUB_PRODUCTION_BRANCH` defaults to `main` and only the publish endpoint uses
it.

## Publish state

Tracked in its own **`publish_state`** table in D1 — deliberately **not** in
Tina's `kv` table, because `indexContent()` calls `contentLevel.clear()` when it
swaps the index and would wipe the flag, leaving the UI claiming everything was
published.

| Status | Meaning |
|---|---|
| `clean` | `main` matches `content`. Nothing to publish. |
| `dirty` | Unpublished changes exist. |
| `publishing` | A publish is in flight. |
| `failed` | The last publish failed; the reason is stored. |

Details worth knowing:

- **Claiming is a single conditional `UPDATE`**, not read-then-write, so two
  concurrent requests cannot both start a publish. Verified by a test that fires
  three simultaneous claims and asserts exactly one wins.
- **A save during a publish does not clear the flag.** That save is not in the
  commit being published, so it must still read as unpublished afterwards.
- **A `publishing` claim older than 10 minutes can be taken over**, so a Worker
  eviction mid-publish cannot leave the button permanently dead.
- **Failures are recoverable** — a retry is allowed straight from `failed`.

---

# Admin white-labelling — upgrade checklist

`scripts/whitelabel-admin.mjs` runs between `tinacms build` and `astro build`,
rewriting the generated admin so it carries the owner's identity rather than
TinaCMS's. It touches only build output, never Tina's source.

| Surface | How |
|---|---|
| Browser tab title | `<title>` rewritten from `brand/brand.json` |
| Favicon | the hashed `favicon-*.svg` is overwritten |
| Header logo | Tina's llama hidden by CSS, ours painted in the same box |
| Asset-load failure message | the one piece of Tina copy an owner can actually see |

**The logo selector is content-based, not structural.** Tina's llama is an
inline SVG with no class or id, so rather than target it by position — which any
layout change breaks — we match the SVG containing the llama's own path data,
which occurs exactly once in the bundle. A restructured header keeps working.

## ⚠️ After ANY `tinacms` version bump

1. Run `npm run build` and read the `[whitelabel]` lines. A warning that the
   llama path was **not found** means Tina redrew the logo.
2. Open `/admin` and confirm the tab title, favicon and header logo are the
   owner's.
3. If the llama is back, find its new path prefix and update
   `LLAMA_PATH_PREFIX`:

   ```bash
   grep -oE 'M1[0-9]\.[0-9]{4} 1[0-9]\.[0-9]{4}' public/admin/assets/index-*.js \
     | sort | uniq -c
   ```

4. Re-check for newly introduced owner-visible copy:

   ```bash
   grep -oiE '.{60}tina.{60}' dist/client/admin/index.html
   ```

The script **fails the build** on a missing admin build or favicon, rather than
silently shipping Tina branding to the owner.

## Why do this at all

Owners who are not developers have no frame for "open source" — an unfamiliar logo reads as
someone else's product rather than as reassurance. The editor should look like
it belongs to them. The cost is a handful of contained markup changes and this
checklist, which is a fair trade for an editing experience an owner trusts.
