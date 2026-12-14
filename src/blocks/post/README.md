# post

Blog posts: the collection, a page for each post (flat URLs, or under site.config.json `posts.path`), its author box and related posts. A post opens with the Hero, can hold the call-to-action box (a boxed Text section, words from Site Settings) and ends with the FAQ. Authors are Team members.

<!-- block:generated: npm run block readme refreshes this part -->
- **Kind:** Module: its own collection and pages.
- **Requires:** `hero`, `faq`, `richText`, `team`
- **Site data:** settings, locations, posts
- **Files:** `PostAuthor.astro`, `PostBody.astro`, `PostPage.astro`, `RelatedPosts.astro`, `island.ts`, `item.ts`, `paths.ts`, `schema.ts`
- **Artwork slots** (src/assets/shapes/index.ts; drawn only when the site has them): none
- **Tokens it reads** (from src/styles/tokens.css; most have fallbacks in the item's CSS): `--c-accent`, `--c-accent-deep`, `--c-mint`, `--c-primary`, `--c-surface`, `--c-text`, `--c-text-muted`, `--font-body`, `--font-heading`, `--fw-heading-bold`, `--fw-heading-light`, `--s-12`, `--s-2`, `--s-3`, `--s-4`, `--s-6`, `--s-8`, `--tone-muted`
<!-- /block:generated -->

## Notes

Add screenshots and anything worth knowing about this section.

Each post page writes BlogPosting structured data (headline, summary, date, the author's team entry, the business as publisher, the page's address). No image yet: the built image's address is not known to the page.
