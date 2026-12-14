/** The blog list's later pages, /<page>/page/2/ and on: page kind,
    rendered by core with `listPage`. Not in the sitemap. */
import { getAllPosts } from '../../lib/data'
import { pageCountFor } from '../../lib/post-list'
import { listPageSlug } from '../core/urls'
import type { ItemPaths } from '../core/render'

export const paths: ItemPaths = {
  paths: async ({ pages }) => {
    const listed = pages.filter((page: any) => page.showPostList)
    if (!listed.length) return []
    const count = pageCountFor((await getAllPosts()).length)
    return listed.flatMap((page: any) =>
      Array.from({ length: count - 1 }, (_, i) => ({
        params: { slug: listPageSlug(page, i + 2) },
        props: { kind: 'page', relativePath: page._sys.relativePath, listPage: i + 2 },
      }))
    )
  },
}
