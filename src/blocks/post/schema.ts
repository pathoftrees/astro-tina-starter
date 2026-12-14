import type { Collection, TinaField } from 'tinacms'
import { headingField, seoFields, slugParse } from '../core/fields'
import { urlFor } from '../core/urls'
import { questionFields } from '../faq/schema'
import siteConfig from '../../../site.config.json'

/**
 * Blog posts are their own collection for the EDITOR's mental model, not for
 * technical reasons — structurally they are close to a page. "Pages" and "Blog
 * posts" are different things in an owner's head, and a list mixing dozens of
 * pages with dozens of posts is unusable.
 */
export const collection: Collection = {
  name: 'post',
  label: 'Blog posts',
  path: 'content/posts',
  format: 'md',
  ui: {
    filename: { parse: slugParse },
    // Flat (/a-post-title/), as many older sites' post URLs already are, so no
    // post needs a redirect.
    router: ({ document }) => urlFor('post', document, { trailingSlash: false }),
  },
  fields: [
    { type: 'string', name: 'title', label: 'Title', isTitle: true, required: true },
    { type: 'datetime', name: 'date', label: 'Published', required: true },
    { type: 'reference', name: 'author', label: 'Author', collections: ['team'] },
    /**
     * Picks the two related posts shown under the article: newest first from
     * the same category. The choices come from site.config.json `postCategories`.
     */
    {
      type: 'string',
      name: 'category',
      label: 'Category',
      options: siteConfig.postCategories,
    },
    { type: 'image', name: 'image', label: 'Main image', description: 'Behind the title at the top, and on related-post cards.' },
    { type: 'string', name: 'imageAlt', label: 'Main image description' },
    /**
     * For blog lists and related-post cards when there is no main image, or
     * it should differ: a post whose only image is too small for the hero's
     * 1400px can still show one in the lists.
     */
    { type: 'image', name: 'cardImage', label: 'Image in blog lists (optional)',
      description: 'Used on the home page and blog list. Leave empty to use the main image.' },
    { type: 'string', name: 'cardImageAlt', label: 'List image description' },
    { type: 'string', name: 'excerpt', label: 'Summary', ui: { component: 'textarea' },
      description: 'Shown in the blog list and in search results.' },
    /**
     * The article. The call-to-action box can be placed anywhere
     * in it; its words and photo come from Site Settings, because they are
     * the same in every post that has one.
     */
    {
      type: 'rich-text',
      name: 'body',
      label: 'Article',
      isBody: true,
      /*
       * Explicitly MDX. Without it this markdown body parsed
       * `<OutstandingBox />` as a raw `html` node rather than the template,
       * so the box never rendered. MDX treats `{` and `<` in prose
       * specially: imported content must escape them.
       */
      parser: { type: 'mdx' },
      templates: [
        {
          name: 'OutstandingBox',
          label: 'Call-to-action box',
          /*
           * The box's words come from Site Settings, so it needs no fields —
           * but Tina's GraphQL schema rejects a template with none ("Input
           * Object type PostBodyOutstandingBoxFilter must define one or more
           * fields"), which took every page down in dev. One editor-only note
           * satisfies it.
           */
          fields: [
            { type: 'string', name: 'note', label: 'Editor note (not shown on the page)' },
          ],
        },
      ],
    },
    // The FAQ page part's heading and questions.
    ...questionFields,
    { type: 'object', name: 'seo', label: 'Search engines', fields: seoFields },
  ],
}

/** Its Site Settings field. */
export const settingsFields: TinaField[] = [
  /**
   * The call-to-action box placed inside blog posts. Pages
   * keep their own copy as a block, so a page can word it differently.
   */
  {
    type: 'object',
    name: 'outstandingBox',
    label: 'Blog call-to-action box',
    fields: [
      headingField('Heading'),
      { type: 'rich-text', name: 'body', label: 'Text' },
      { type: 'image', name: 'image', label: 'Photo' },
      { type: 'string', name: 'imageAlt', label: 'Photo description' },
    ],
  },
]
