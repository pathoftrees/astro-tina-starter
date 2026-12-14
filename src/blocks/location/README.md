# location

Locations: one entry per business location (address, phone, hours, map), each its own LocalBusiness in the page's structured data. The hero, header, footer, booking panel and Locations section read them.

<!-- block:generated: npm run block readme refreshes this part -->
- **Kind:** Module: its own collection and pages.
- **Requires:** nothing
- **Site data:** none
- **Files:** `item.ts`, `schema.ts`
- **Artwork slots** (src/assets/shapes/index.ts; drawn only when the site has them): none
- **Tokens it reads** (from src/styles/tokens.css; most have fallbacks in the item's CSS): none
<!-- /block:generated -->

## Notes

Add screenshots and anything worth knowing about this section.

Three optional fields: `bookingUrl`: this location's own booking link, shown by the Locations section; empty means the site-wide link. `latitude` and `longitude`: written as `geo` in the location's structured data by core (`Base.astro`), only when both are set.
