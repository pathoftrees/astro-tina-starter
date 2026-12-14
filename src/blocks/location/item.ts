import type { ItemInfo } from '../types'

/** Locations: one entry per business location (address, phone, hours, map),
    each its own LocalBusiness in the page's structured data. The hero, header,
    footer, booking panel and Locations section read them. */
export const item: ItemInfo = { kind: 'module', name: 'location' }
