/**
 * The blog list's shape, shared by the route (which builds one URL per page)
 * and PostList (which renders a page): the newest three on every page, then
 * eight per page.
 */
export const LATEST = 3
export const PER_PAGE = 8

/** How many grid pages a list of posts needs. */
export const pageCountFor = (postCount: number) =>
  Math.max(1, Math.ceil(Math.max(0, postCount - LATEST) / PER_PAGE))
