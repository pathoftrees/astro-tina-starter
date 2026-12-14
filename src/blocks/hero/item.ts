import type { ItemInfo } from '../types'

/** The page's h1, its intro, main image, badge and booking buttons. The
    buttons read the booking link from Site Settings and the phone number from
    the first location. */
export const item: ItemInfo = {
  kind: 'pagePart',
  name: 'hero',
  position: 'before',
  order: 0,
  siteData: ['settings', 'locations'],
  hiddenOnPlain: true,
}
