/**
 * This site's decorative artwork, by slot.
 *
 * Sections never import artwork themselves: they ask for a slot by name
 * (src/blocks/core/artwork.ts lists the slots) and draw nothing when the site
 * has none. This starter ships none. To add some, put the files in this
 * folder and name them here, for example:
 *
 *   import sectionShape from './section-shape.svg?url'
 *   import cardBlobA from './card-blob-a.png'
 *   export const artwork = { sectionShape, cardBlobA }
 *
 * Each section's README (src/blocks/<section>/README.md) lists the slots it
 * reads and what each one is for.
 */
export const artwork = {}
