# team

Team: the people collection, a profile page for each person with career text (flat URLs, or under site.config.json `team.path`), and the cards the Team section and profiles share. Profiles open with the Hero and end with the booking panel's buttons.

<!-- block:generated: npm run block readme refreshes this part -->
- **Kind:** Module: its own collection and pages.
- **Requires:** `hero`
- **Site data:** settings, locations
- **Files:** `TeamCards.astro`, `TeamPage.astro`, `TeamProfile.astro`, `island.ts`, `item.ts`, `paths.ts`, `schema.ts`
- **Artwork slots** (src/assets/shapes/index.ts; drawn only when the site has them): `profileTeamLayer`, `sectionShape`, `teamTopLayer`
- **Tokens it reads** (from src/styles/tokens.css; most have fallbacks in the item's CSS): `--c-accent`, `--c-accent-deep`, `--c-action-link`, `--c-primary`, `--c-surface`, `--c-text-muted`, `--c-text-on-dark-soft`, `--font-heading`, `--fw-heading-bold`, `--s-1`, `--s-12`, `--s-16`, `--s-2`, `--s-3`, `--s-4`, `--s-6`, `--s-8`, `--tap`, `--tone-fg`, `--tone-muted`
<!-- /block:generated -->

## Notes

Add screenshots and anything worth knowing about this section.
