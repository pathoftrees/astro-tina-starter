import type { ItemInfo } from '../types'

/** The site footer: logo, contact column for every location, link columns,
    socials and the legal bar (from Site Settings and Locations). Not on a
    Plain page. */
export const item: ItemInfo = { kind: 'sitePart', name: 'footer', slot: 'footer', siteData: ['settings', 'locations'], hiddenOnPlain: true }
