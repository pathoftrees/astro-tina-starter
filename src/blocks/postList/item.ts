import type { ItemInfo } from '../types'

/** The blog list: straight after the sections, with its later
    pages at /<page>/page/2/ and on. Uses latestPosts' layout for the newest
    three. */
export const item: ItemInfo = { kind: 'pagePart', name: 'postList', position: 'after', order: 0, siteData: ['posts'], requires: ['post', 'latestPosts'] }
