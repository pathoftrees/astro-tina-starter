import type { ItemInfo } from '../types'

/** The site header: logo, main menu with dropdowns (from Site Settings) and
    the booking button. Not on a Plain page. */
export const item: ItemInfo = { kind: 'sitePart', name: 'header', slot: 'header', siteData: ['settings'], hiddenOnPlain: true }
