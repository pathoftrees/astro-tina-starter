/**
 * Blog post pages: flat, as many older sites' post URLs already are
 * (/a-post-title/), unless site.config.json sets `posts.path`.
 */
import { getAllPosts, getPost } from '../../lib/data'
import { slugFor, urlFor } from '../core/urls'
import type { ItemPaths } from '../core/render'

export const paths: ItemPaths = {
  kind: 'post',
  paths: async () =>
    (await getAllPosts()).map((post: any) => ({
      params: { slug: slugFor('post', post) },
      props: { kind: 'post', relativePath: post._sys.relativePath },
    })),
  sitemap: async () => (await getAllPosts()).map((post: any) => ({ path: urlFor('post', post), priority: '0.5' })),
  load: async (relativePath, { businessName }) => {
    const [res, posts] = await Promise.all([getPost(relativePath), getAllPosts()])
    const post = res.data.post
    // Two related posts: the newest others in the same category.
    const others = posts.filter((p: any) => p._sys.relativePath !== relativePath)
    const related = [
      ...others.filter((p: any) => post.category && p.category === post.category),
      ...others.filter((p: any) => !post.category || p.category !== post.category),
    ].slice(0, 2)
    return {
      title: post.seo?.metaTitle ?? `${post.title} | ${businessName}`,
      description: post.seo?.metaDescription ?? post.excerpt ?? undefined,
      props: { post, related },
    }
  },
}
