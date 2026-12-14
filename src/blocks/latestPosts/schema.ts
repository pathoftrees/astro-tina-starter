import type { TinaField } from 'tinacms'
import { headingField } from '../core/fields'

export const fields: TinaField[] = [
  /**
   * "Latest Blog": the three newest posts, after the questions — which is
   * why it is a page field and not a section (sections come before the
   * questions). Newest by date, so it never needs updating.
   */
  { type: 'boolean', name: 'showLatestPosts', label: 'Show the latest blog posts after the questions' },
  { ...headingField('Heading above the latest posts'), name: 'latestPostsHeading' },
]
