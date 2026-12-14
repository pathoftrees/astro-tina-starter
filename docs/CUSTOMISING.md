# Making it yours

The look, the menu, the sections and the words the editor uses. Most of this
is a job for your AI assistant: tell it what you want in plain words and point
it at the section below. After each change it should build, then check the
pages in `npm run dev` and click through the editor (`CLAUDE.md`, "Checking
your work").

## Your colours

All colours live in **`src/styles/tokens.css`**, at the top. The pages never
use a colour directly, so changing these few values restyles the whole site.

| Token | Used for |
|---|---|
| `--c-primary` | Headings, text, dark sections |
| `--c-primary-deep` | The footer |
| `--c-accent` | Buttons, highlights |
| `--c-accent-deep` | Buttons on hover |
| `--c-cream`, `--c-mint` | The two light section backgrounds |
| `--c-surface` | White sections |

Below them are colours derived from these (text on dark backgrounds, borders,
the footer's links). Ask your AI assistant to adjust those to match, and to
**check every text colour against its background for contrast** (WCAG AA:
4.5 to 1 for body text). The comment at the top of the file lists the pairs
that were checked.

**Background names in the editor.** Each section has a Background choice. Its
names come from `site.config.json` → `editor` → `toneLabels` (now White,
Light, Soft colour, Accent colour, Dark). Rename them to match what they look
like with your colours, e.g. "Sand" or "Navy".

## Your fonts

Fonts are served from your own site, not from Google, so no visitor's browser
contacts another company. They are in `src/assets/fonts/`, declared in
`src/styles/fonts.css`, and chosen in `tokens.css` (`--font-heading`,
`--font-body`).

To change them, ask your AI assistant to download the new font's `.woff2`
files (Google Fonts and Fontsource offer open-licence fonts), add them the
same way, and update the two tokens. **A paid font needs a licence that
covers websites.**

## Your logo and icon

- **On the site:** upload your logo in the editor: **Site Settings → Header
  logo** (and the footer logo).
- **The browser-tab icon:** replace `public/favicon.png` (32 by 32 pixels)
  and `public/favicon.ico`.
- **In the editor itself:** `brand/` holds the logo and title the editor
  shows (`admin-logo.svg`, `admin-wordmark.svg`, `brand.json`). The build
  puts them in place of TinaCMS's own (`scripts/whitelabel-admin.mjs`).

## The menu and footer

In the editor: **Site Settings → Main menu**, **Footer link columns**, and
the footer's other fields. A page appears in the menu only once you add it
there.

## Sections

The sections available are listed in `src/blocks/installed.json`; each has a
folder in `src/blocks/` with a `README.md`. The `/examples/` page shows them
all with placeholders.

- **Rename a section or its fields for the editor,** hide fields you never
  use, or limit a choice to fewer options: `site.config.json` → `editor` →
  `items`. The format is at the top of `src/blocks/core/editor.ts`. For
  example, to call the team "Our people" and hide a field:

  ```json
  "editor": {
    "toneLabels": { "white": "White", "dark": "Navy" },
    "items": {
      "teamGrid": { "label": "Our people", "hide": ["topLayer"] }
    }
  }
  ```

- **Turn a section off:** `npm run block remove <name>` (e.g. `video`). It
  refuses while any page still uses that section or another section needs
  it, and says which; take it off those pages in the editor first.
- **A new kind of section:** ask your AI assistant; `CLAUDE.md` says how.

## Decorative artwork

Some sections can draw decorative shapes (a texture behind a band, a curve
along an edge, blobs behind icons). This starter ships none, so they draw
nothing. To add some, put the images in `src/assets/shapes/` and name them in
`src/assets/shapes/index.ts`; each section's `README.md` lists the names
("slots") it looks for.

## Site-wide settings

`site.config.json`:

| Setting | What it is |
|---|---|
| `siteUrl` | The site's full address, e.g. `https://example.com`. Used in the sitemap and in the data given to search engines |
| `businessType` | The kind of business, as schema.org names it: `LocalBusiness`, or something more specific such as `Plumber`, `Dentist`, `HairSalon`, `Restaurant` |
| `country` | Two-letter country code, e.g. `AU` |
| `postCategories` | The categories a blog post can have |
| `editor` | What the editor calls things (above) |

## Replace the placeholders

Every page, photo, team member, location and post in `content/` and
`src/assets/uploads/` is a placeholder. Replace them in the editor
(`docs/EDITING.md`); delete the placeholder images from `src/assets/uploads/`
once nothing uses them. Delete the `examples` page when you no longer need it.
