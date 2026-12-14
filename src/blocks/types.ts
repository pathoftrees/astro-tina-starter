/**
 * What every section ("item") declares about itself. Read by both
 * halves of the registry. No .astro imports anywhere in this file or in an
 * item's item.ts/schema.ts: Tina's build bundles them and cannot load .astro.
 */
export type SiteData = 'settings' | 'locations' | 'posts'

export interface ItemInfo {
  /** section: owners add, remove and reorder them. pagePart: a fixed place on
      every page, with page-level fields. sitePart: configured once in Site
      Settings. module: a collection with its own paths. */
  kind: 'section' | 'pagePart' | 'sitePart' | 'module'
  /** For a section, its Tina template name. Never changes: content files
      store it (`_template: profile`). */
  name: string
  /** Page and site parts rendered inside the page: before or after the
      sections, and their order within that group. Site parts rendered by the
      layout instead (header, footer): which of its slots. */
  position?: 'before' | 'after'
  slot?: 'header' | 'footer'
  order?: number
  /** Site data the item reads, so the page and the editor's island preview
      can both supply it. */
  siteData?: SiteData[]
  /** For a section: the field that becomes the page's h1 when the section is
      first on a Plain page (no hero). Profile: `name`. */
  h1Field?: string
  /** A page or site part left off a Plain page ("only the sections"): the
      hero, the booking panel, the header and footer. */
  hiddenOnPlain?: boolean
  /** Other items this one uses (its components, fields or collection). The
      registry refuses to build without them; `npm run block add` brings them. */
  requires?: string[]
}
