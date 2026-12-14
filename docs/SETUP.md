# Setup: from nothing to a live site you can edit

Do these steps once, in order. Each one says what **you** click on a website
and what your **AI assistant** runs in the terminal (the grey boxes). Ask your
assistant to read `CLAUDE.md` first, then work through this file with you one
step at a time, checking each step worked before the next.

**Time:** about half a day, much of it waiting for Cloudflare.

Throughout, `my-site` stands for your site's short name: lower case, no
spaces, e.g. `acme-plumbing`. Use the same one everywhere.

> **Why so many steps?** Most website builders do this for you and charge
> every month for it. Here you set it up once, in accounts you own, and it
> costs nothing to run. Each step is ordinary; there are just a few of them.

---

## 0. What you need first

| | |
|---|---|
| A computer | Mac, Windows or Linux |
| **Node.js 24** and **Git** | Your AI assistant can check and install these |
| A **GitHub** account | Free: github.com |
| A **Cloudflare** account | Free: cloudflare.com |
| **A domain whose DNS is on Cloudflare** | Required. The editor's sign-in only works on your own domain, not on Cloudflare's free `workers.dev` address. A subdomain is fine (e.g. `new.example.com` while you build, the real domain later) |
| Docker Desktop | Only needed later, when updating the software (`docs/UPGRADING.md`) |

If your domain is registered somewhere else, Cloudflare's dashboard has an
**Add a domain** flow that moves its DNS to Cloudflare. Your email keeps
working as long as the email records come across, which the flow checks;
ask your AI assistant to compare the records before and after.

---

## 1. Make your own copy on GitHub

1. Open the starter's page on GitHub and click **Use this template** →
   **Create a new repository**.
2. **Owner:** your own account. **Name:** `my-site`. **Private.**
   Leave **Include all branches** unticked. (GitHub copies a template's
   branches with unrelated histories, and Publish needs `main` to grow out of
   `content`; step 2 creates `main` the right way.)
3. **Settings → Rules → Rulesets → New branch ruleset** (or **Branches → Add
   rule** on older screens): target branch `main`, turn on **Block force
   pushes**, save.

> **The one rule that matters:** nothing is ever committed straight to `main`.
> Everything goes to `content` and reaches `main` only through **Publish**.
> If `main` gets a change of its own, Publish stops working. `CLAUDE.md` tells
> your AI assistant the same.

## 2. Get it onto your computer and try it

```bash
git clone <your repository's address> my-site
cd my-site
git branch --show-current        # must say: content
git push origin content:main     # creates main as a copy of content
npm ci
npm run dev
```

On GitHub, check that your repository now has two branches, `content` and
`main`, and that **Settings → General → Default branch** is `content`.

Open http://localhost:4321 to see the placeholder site and
http://localhost:4321/admin to try the editor. (If `/admin` shows the home
page the first time, open it again. Locally it first asks you to **Enter Edit
Mode**: click it.) Locally there is no sign-in, and
**Save** writes straight to the files on your computer, which makes this a
safe place to practise.

Stop it with Ctrl+C when you are done.

## 3. Name your site

Your AI assistant makes these edits:

| File | Change |
|---|---|
| `wrangler.jsonc` | `"name"` → `my-site`; `"database_name"` → `my-site-tina`; `GITHUB_OWNER` → your GitHub username; `GITHUB_REPO` → `my-site` |
| `site.config.json` | `siteUrl` → the address the site will have, e.g. `https://new.example.com` |
| `brand/brand.json` | `adminTitle` → what the editor's browser tab should say |
| `package.json` | `"name"` → `my-site` (optional) |

Then commit them to `content` and push (`CLAUDE.md` says how).

## 4. Connect to Cloudflare and create the database

The editor keeps a searchable index of your pages in a small Cloudflare
database (D1). Visitors never touch it.

```bash
npx wrangler login
npx wrangler d1 create my-site-tina
```

`wrangler login` opens your browser to approve access to your Cloudflare
account. The second command prints a `database_id`: put it in `wrangler.jsonc`
under `d1_databases`.

## 5. First deploy

```bash
npm run build
npm run deploy
```

This puts the site on Cloudflare for the first time, so that it exists for
the next steps.

> ⚠️ **Do this straight away:** the first deploy creates a storage space
> called `SESSION` and records its id only in `dist/server/wrangler.json`, a
> file that is rebuilt every time. Copy that id into `wrangler.jsonc` under
> `kv_namespaces` (replacing `<kv namespace id>`), or every later deploy
> creates another one.

## 6. Give it your domain

Your AI assistant adds your domain to `wrangler.jsonc`, beside `"name"`, and
switches off the free `workers.dev` address (the editor's sign-in cannot
protect it):

```jsonc
"routes": [{ "pattern": "new.example.com", "custom_domain": true }],
"workers_dev": false,
"preview_urls": false,
```

then deploys again:

```bash
npm run build
npm run deploy
```

Cloudflare creates the DNS record and the security certificate itself.
"Connection not secure" for the first few minutes is normal. You can see the
domain under **Workers & Pages** → `my-site` → **Settings** → **Domains &
Routes**.

> Cloudflare's other pages may suggest buying "Advanced Certificate Manager".
> **You do not need it** for this.

## 7. Protect the editor: Cloudflare Access

This is what makes `/admin` ask for an email code, and refuse everyone you
have not listed.

In the dashboard: **Zero Trust**. The first time, it asks you to choose a
**team name** (it becomes `<team>.cloudflareaccess.com`) and a plan: choose
the **Free** plan. Cloudflare's docs say it still asks for payment details
on the free plan, and that you are not charged. Then →
**Access** → **Applications** → **Add an application** → **Self-hosted**.

Add **five** destinations, all on your domain:

| Path |
|---|
| `admin` |
| `admin/*` |
| `api/tina` |
| `api/tina/*` |
| `tina-island/*` |

All five matter. `tina-island/*` is the editor's live preview: it shows
**unpublished** changes, so without it anyone could read them.

- **Policy:** Action **Allow**, Include **Emails**: your address and anyone
  else who will edit.
- **Login methods:** **One-time PIN** only (a code by email); turn off
  "accept all identity providers".
- **Instant Auth:** on.

Then copy two values for your AI assistant to put in `wrangler.jsonc` →
`vars`:

| Value | Where to find it | Goes in |
|---|---|---|
| Application Audience (AUD) tag | The application → **Additional settings** (near the bottom); 64 characters | `CF_ACCESS_AUD` |
| Team name | The `<team>` in `<team>.cloudflareaccess.com` | `CF_ACCESS_TEAM_DOMAIN` |

And the editors' email addresses, comma-separated, in `TINA_ALLOWED_EMAILS`
(the editor checks them a second time).

> ⚠️ **`wrangler.jsonc` wins over the dashboard.** The `vars` there overwrite
> the Cloudflare dashboard on every deploy. Change them in the file, never in
> the dashboard.

## 8. Let the editor save to GitHub

When you press Save, the editor writes to your repository using a GitHub
token that can touch **only this one repository**.

On GitHub: **Settings** (your profile) → **Developer settings** →
**Personal access tokens** → **Fine-grained tokens** → **Generate new token**:

- **Repository access:** Only select repositories → `my-site`
- **Permissions → Contents:** Read and write. Nothing else.
- An expiry date: GitHub makes you choose one. Put a reminder in your
  calendar; when it expires, Save stops working until you make a new one.

Copy the token (GitHub shows it once) and give it to Cloudflare:

```bash
npx wrangler secret put GITHUB_PERSONAL_ACCESS_TOKEN
```

It asks you to paste the token. **Paste it there, not into a chat with
anyone, your AI assistant included**, and never into a file.

## 9. A token for the build to update the index

Each publish rebuilds the editor's index in the database. The token
Cloudflare creates for building cannot write to databases (its permissions
are listed in Cloudflare's Workers Builds docs, and D1 is not among them), so
make one that can only do that:

Cloudflare dashboard → your profile icon → **My Profile** → **API Tokens** →
**Create Token** → **Custom token**:

- **Name:** `my-site D1 index`
- **Permissions:** Account → **D1** → **Edit**
- **Account resources:** your account

Keep it for the next step; Cloudflare shows it once.

## 10. Build automatically on Publish: Workers Builds

First, on GitHub, let Cloudflare see your repository: your profile picture →
**Settings** → **Applications** → **Installed GitHub Apps** → **Cloudflare
Workers and Pages** → **Configure** → **Repository access** → add `my-site`
→ **Save**. (If it is not listed yet, connecting below installs it; come back
here if your repository does not appear.)

Then in Cloudflare: **Workers & Pages** → `my-site` → **Settings** →
**Build** → **Connect** → GitHub → your repository, and set:

| Setting | Value |
|---|---|
| **Production branch** | **`main`** (not `content`) |
| Builds for non-production branches | **Off** |
| Build command | `npm run build && npm run index:ci` |
| Deploy command | `sh scripts/deploy-if-current.sh` |
| Root directory | `/` |
| API token | **Create new token** |

**Variables and secrets** (in the same Build settings):

| Name | Value | Type |
|---|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | your account ID (dashboard → Workers & Pages, right-hand side) | Text |
| `CLOUDFLARE_D1_DATABASE_ID` | the `database_id` from step 4 | Text |
| `GITHUB_BRANCH` | `content` | Text |
| `TINA_D1_TOKEN` | the token from step 9 | **Secret** |

> ⚠️ **Production branch must be `main`.** With `content`, every single Save
> would rebuild and go live, and Publish would mean nothing.
>
> If Cloudflare offers to open a pull request to "update wrangler.jsonc",
> **decline**. It is reading `main` before your first publish; step 11 fixes
> that.

## 11. First publish

Make sure everything from steps 3–7 is committed to `content` and pushed.
Then, once only, your AI assistant copies `content` to `main` by hand (from
now on the **Publish** button does this):

```bash
git push origin content:main
```

Cloudflare starts a build. Watch it: **Workers & Pages** → `my-site` →
**Deployments** (or **Builds**). It takes about five minutes. If it fails,
copy the build log to your AI assistant.

## 12. Check it all works

Your AI assistant runs these, with your domain in place of `new.example.com`:

```bash
B=https://new.example.com
curl -s -o /dev/null -w "%{http_code}\n" $B/                # 200: the site is public
curl -s -o /dev/null -w "%{http_code}\n" $B/admin/          # 302: the editor asks for sign-in
curl -s -o /dev/null -w "%{http_code}\n" $B/api/tina/gql    # 302: so does the editor's back end
curl -s -o /dev/null -w "%{http_code}\n" -X POST \
  -H "content-type: application/x-tina-preview+json" -d "{}" \
  "$B/tina-island/page?relativePath=home.md"                 # 302: and its preview
curl -s $B/ | grep -o '<meta name="robots"[^>]*>'           # noindex, until you go live
```

Then, yourself:

- [ ] `https://new.example.com/admin` asks for your email, sends a code, and
      opens the editor.
- [ ] Change a word on the home page and **Save**. On GitHub, the `content`
      branch has a new commit; Cloudflare does **not** start a build.
- [ ] Open **Publish** in the editor's menu; it lists your change. Press it.
      One build starts; about five minutes later the live site has the change.
- [ ] Upload a photo in the editor; it appears in the preview straight away.

If any of these fails, stop and fix it before going further: everything after
this assumes they work.

## 13. Make it yours

`docs/CUSTOMISING.md`: colours, fonts, logo, menu, which sections you use,
and what the editor calls things. Then replace every placeholder page, photo,
team member, location and post with your own (`docs/EDITING.md`). The
`/examples/` page has one of every section to copy from; delete it when you
no longer need it.

## 14. Going live

The site is hidden from search engines until you decide otherwise. When you
are ready:

1. **Remove the "noindex":** the `<meta name="robots" ...>` line in
   `src/layouts/Base.astro`, and the `X-Robots-Tag` line in `public/_headers`.
   Do this in its own commit, so one undo puts it back.
2. **Your real domain:** add it as a custom domain (step 6), add it to the
   Access application's destinations (step 7), and update `siteUrl` in
   `site.config.json`.
3. **Old addresses:** if you are replacing an older website, every address
   it had should still lead somewhere. List them (its `sitemap.xml` is a good
   start) and add redirects to `public/_redirects`, one line each with `301`,
   once with and once without the final `/`.
4. **www and http:** in Cloudflare, turn on **SSL/TLS → Edge Certificates →
   Always Use HTTPS**, and add a redirect rule from `www` to your bare domain
   (**Rules → Redirect Rules**, Cloudflare's "Redirect from WWW to root"
   template). The `www` name needs a DNS record to exist: type `AAAA`, name
   `www`, address `100::`, **Proxied**.
5. **Tell Google:** add the site to Google Search Console and submit
   `https://<your domain>/sitemap.xml`.

## If something goes wrong

| Symptom | Usual cause |
|---|---|
| The editor says `GraphQL schema not found` | `GITHUB_BRANCH` differs somewhere: it must be `content` in `wrangler.jsonc` and in the build variables |
| Every Save starts a build | The production branch in step 10 is `content`; set it to `main` |
| Publish says the branches have split | Something was committed straight to `main`. Ask your AI assistant to read `docs/branch-model.md` |
| `/admin` opens without asking for a code | The Access application is missing a path, or you are on the `workers.dev` address |
| A setting you changed in the dashboard keeps reverting | It is in `wrangler.jsonc` `vars`; change it there |
| The build fails with `npm ci` and `Missing: @emnapi/...` | The package-lock was made on a Mac; `docs/UPGRADING.md` |
| The build fails while indexing, mentioning D1 or authentication | `TINA_D1_TOKEN` is missing, or lacks D1 Edit (step 9) |
| Save fails after months of working | The GitHub token from step 8 expired; make a new one and repeat its `secret put` |
