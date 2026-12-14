# Editing your site

Everything here happens in your browser. No code, no files.

## Open the editor

Go to `https://<your domain>/admin`. Enter your email address; Cloudflare
emails you a code; enter it. (Only the addresses listed during setup can get
in.)

The editor has two halves: a **form** on the left and a **live preview** of
the page on the right.

## Change words and photos

1. Choose a page from the list (or go to the page on your site first, then
   open `/admin`).
2. **Click anything in the preview**: a heading, a paragraph, a photo, a
   question. The form jumps to that field.
3. Type, or choose a new photo. The preview updates as you go.
4. Press **Save**.

**Headings:** select some words and press **Cmd+B** (Mac) or **Ctrl+B**
(Windows) to set them in the bold style. That is the only formatting a
heading takes.

**Photos:** upload from your computer in the image field. Any size is fine:
the site makes small, fast versions for phones by itself. Then fill in the
description next to it: a few words saying what the photo shows, for people
who cannot see it. Leave it empty only for purely decorative pictures.

## Save is not Publish

- **Save** keeps your change safely (in GitHub, on the `content` branch). It
  is **not on the live site yet**. Save as often as you like.
- **Publish** (in the editor's menu) shows everything saved since the last
  publish, and puts it all live together. The live site updates about **five
  minutes** later.

So you can work on several pages over a few days, check them in the preview,
and publish once when it all looks right.

## Add, move or remove a section

In a page's form, the **Page sections** list holds its sections in order.

- **Add:** the **+** button, then choose a kind of section. The `/examples/`
  page shows what each one looks like.
- **Move:** drag a section up or down by its handle.
- **Remove:** the bin icon. (Until you publish, nothing is lost from the live
  site; and every saved version stays in GitHub's history.)

Most sections have a **Background** choice. Alternate them down the page so
neighbouring sections do not blur together.

## Pages

**Pages → Add** creates a new page. Its file name becomes its web address:
`about-us` becomes `/about-us/`. Fill in the **heading** and the **Search
engines** box at the bottom (a title and a one- or two-sentence description
for Google).

A new page is not in the menu until you add it: **Site Settings → Main menu**.

**Unlisted** keeps a page out of the sitemap; anyone with its address can
still open it. **Plain page** removes the header and footer, for a landing
page.

## Site Settings

Edited once, shown everywhere: the business name, logos, main menu, footer
link columns, the booking or contact button's words and link, the "page not found"
words. Site Settings opens on the "page not found" page, which shows the
header and footer as a preview.

## Team, locations and the blog

Each has its own list in the editor's menu.

- **Team:** each person's card. Fill in the career text and they get a
  profile page of their own.
- **Locations:** address, phone, email, opening hours and map for each place
  of business. The contact page and footer show them, and search engines
  get them too.
- **Blog posts:** title, date, author (a team member), main image, summary,
  the article, and optional questions and answers at the end.

## Things to know

- **Two people editing the same page at once** can overwrite each other.
  Agree who is editing what.
- **If Publish says something is wrong**, nothing you saved is lost and the
  live site is unchanged. Ask your AI assistant to read `docs/branch-model.md`
  and the error.
- **Removing a page that was live?** Its old address will show "page not
  found". If people may still have it bookmarked or Google knows it, ask your
  AI assistant to add a redirect to `public/_redirects`.
- **The editor never touches the public site directly.** Visitors only ever
  see what has been published.
