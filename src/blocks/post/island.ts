/** The editor's preview of a blog post. */
import { documentIsland } from '../../lib/island-helpers'
import PostBody from './PostBody.astro'

export const island = documentIsland('post', PostBody)
