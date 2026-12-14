import type { ItemInfo } from '../types'

/** Blog posts: the collection, a page for each post (flat URLs, or under
    site.config.json `posts.path`), its author box and related posts. A post
    opens with the Hero, can hold the call-to-action box (a boxed Text
    section, words from Site Settings) and ends with the FAQ. Authors are
    Team members. */
export const item: ItemInfo = {
  kind: 'module',
  name: 'post',
  siteData: ['settings', 'locations', 'posts'],
  requires: ['hero', 'faq', 'richText', 'team'],
}
