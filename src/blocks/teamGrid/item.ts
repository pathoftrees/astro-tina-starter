import type { ItemInfo } from '../types'

/** Cards for picked people from the Team collection. The booking buttons read Site Settings and the first location's phone. */
export const item: ItemInfo = { kind: 'section', name: 'teamGrid', siteData: ['settings', 'locations'], requires: ['team'] }
