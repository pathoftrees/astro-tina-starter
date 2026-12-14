import type { ItemInfo } from '../types'

/** Contact details, opening hours and addresses, from the Locations collection. */
export const item: ItemInfo = { kind: 'section', name: 'locations', siteData: ['locations'], requires: ['location'] }
