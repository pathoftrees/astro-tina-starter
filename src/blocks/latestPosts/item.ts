import type { ItemInfo } from '../types'

/** "Latest Blog": the three newest posts, after the questions. */
export const item: ItemInfo = { kind: 'pagePart', name: 'latestPosts', position: 'after', order: 2, siteData: ['posts'], requires: ['post'] }
