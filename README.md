# Astro + Tina website starter

A website for a small business that **you edit by clicking on the page**, and
that **you own outright**: the code, the words, the photos, the hosting account
and the domain. No website-builder subscription, no per-seat fee for the
editor, no agency in the middle.

It was built for a real business site in 2026 and then emptied of everything
that belonged to that business. What is left is the machinery, some
placeholder pages, and a set of page sections you can mix and match.

## What you get

- **Pages you edit visually.** Open `/admin` on your own site, sign in with a
  code sent to your email, click any heading, paragraph or photo, and change
  it. Nothing goes live until you press **Publish**.
- **A fast, plain website for visitors.** Every page is built ahead of time
  into simple files. There is no database or login anywhere a visitor goes,
  no tracking, and nothing from other companies loads on your pages (fonts
  are served from your own site).
- **Sections to build pages from:** text with a photo, feature icons, numbered
  steps, link cards, a photo gallery, a YouTube video (YouTube loads only when
  someone presses play), team members with their own profile pages, locations
  with opening hours, questions and answers, and a blog. The `/examples/`
  page shows one of each.
- **Good habits built in:** responsive images in modern formats, search-engine
  data for your business and pages, a sitemap, accessible colours, and a
  redirect file for when addresses change.

## Is this right for you?

**Yes, if** you (or someone at the business) will edit the site without
wanting to learn code, and you are willing to do a careful one-off setup with
an AI assistant's help. That person editing is who this was built for.

**Probably not, if** you are a developer happy editing text files (a plain
Astro site is simpler, with fewer moving parts), or if you need online
shopping, member logins or forms that store data: this starter has none of
those.

**What it asks of you:**

- **About half a day of setup**, once, following `docs/SETUP.md` in order.
  Your AI assistant can do the typing in the terminal; you click through the
  Cloudflare and GitHub websites.
- **Occasional upkeep.** The editor (TinaCMS) releases updates, and a few
  times a year someone should update it and check the editor still works
  (`docs/UPGRADING.md`). If you never update, the public site keeps working;
  you just fall behind on fixes.
- **No one to call.** This was given to you as is, with no support. Your AI
  assistant, `CLAUDE.md` and these docs are the help desk.

**Running costs.** Check current prices before relying on these; they were
right when this was written (December 2026) as far as we know.

| | |
|---|---|
| Domain name | Whatever your registrar charges each year |
| Cloudflare (hosting, database, editor sign-in) | The free plan has been enough. Editor sign-in (Cloudflare Access, part of Zero Trust) is free for a small number of people, but signing up asks for payment details even on the free plan |
| GitHub (where the site's files live) | Free |
| TinaCMS (the editor) | Free: it runs in your own Cloudflare account, not on Tina's paid cloud |

## How it works, in one paragraph

Your site lives in a **GitHub repository**: a folder of files with its full
history. The editor at `/admin` saves your changes into that repository, on a
branch called `content`. When you press **Publish**, those changes are copied
to the `main` branch, and **Cloudflare** rebuilds the site from `main` and
puts it live about five minutes later. Cloudflare also guards the editor, so
only the email addresses you list can open it.

## Where to start

1. **`docs/SETUP.md`**: the one-off setup, from nothing to a live site you can
   edit. Do it first, in order.
2. **`docs/EDITING.md`**: day-to-day editing and publishing.
3. **`docs/CUSTOMISING.md`**: your colours, fonts, logo, menu and sections.
4. **`CLAUDE.md`**: instructions for your AI assistant. Ask it to read this
   file before it changes anything. (`AGENTS.md` points other AI tools there.)
5. **`docs/UPGRADING.md`**: updating the software safely.

## What is in here

| Folder or file | What it is |
|---|---|
| `content/` | Your words: pages, blog posts, team, locations, Site Settings |
| `src/assets/uploads/` | Your photos and images (uploads from the editor land here) |
| `src/blocks/` | The page sections; each has a `README.md` |
| `src/styles/tokens.css` | Colours, type sizes and spacing |
| `site.config.json` | A few site-wide settings: web address, business type, names in the editor |
| `wrangler.jsonc` | Cloudflare settings |
| `brand/` | The logo and title shown in the editor |
| `lib/tina-cloudflare/` | What runs the editor on Cloudflare; no need to touch it |
| `public/_headers`, `public/_redirects` | Response headers, and redirects for old addresses |
| `scripts/` | Build checks and helpers |

## Licence

MIT: see `LICENSE`. Use it, change it, give it away.

The fonts (Outfit and Lato) are under the SIL Open Font Licence. The
placeholder images are plain grey boxes made for this starter.
