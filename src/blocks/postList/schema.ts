import type { TinaField } from 'tinacms'
import { headingField } from '../core/fields'

export const fields: TinaField[] = [
  /**
   * The blog list: the newest three, then every other post
   * in a grid, eight per page at /<page>/page/2/ and on.
   */
  { type: 'boolean', name: 'showPostList', label: 'Show the list of all blog posts' },
  { ...headingField('Heading above the blog list'), name: 'postListHeading' },
]
