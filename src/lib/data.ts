import { requestWithMetadata } from '@tinacms/astro'
import { tinaClient } from './tina-client'

/**
 * Every node of a Tina connection, following cursors to the end.
 *
 * A connection query returns at most 50 nodes when `first` is not given
 * (@tinacms/graphql resolver: `let limit = 50; if (first) { limit = first }`).
 * Relying on that default silently drops every node after the 50th: those
 * pages 404 in dev and are missing from the build. Paging with `after` uses only the standard cursor arguments, so it
 * does not depend on how a database adapter treats `first: -1`.
 *
 * Do not check the result against `totalCount`: it counts the nodes in the
 * page returned, not the whole collection (the last page of a 56-page
 * collection reports 6), and a check against it took every page down.
 */
async function allNodes(
  fetchPage: (after?: string) => Promise<{ data: any }>,
  key: string,
): Promise<any[]> {
  const nodes: any[] = []
  let after: string | undefined
  for (let guard = 0; guard < 1000; guard++) {
    const res = await fetchPage(after)
    const conn = res.data[key]
    nodes.push(...(conn.edges ?? []).map((e: any) => e!.node))
    if (!conn.pageInfo?.hasNextPage) return nodes
    after = conn.pageInfo.endCursor
  }
  throw new Error(`${key}: more than 1000 pages of results`)
}

/**
 * @param origin  pass the request origin when running inside the Worker (the
 *                island route); omit during prerender to use the build-time
 *                datalayer.
 */
export const getPage = (relativePath: string, origin?: string) =>
  requestWithMetadata(tinaClient(origin).queries.page({ relativePath }))

/** Every page, for getStaticPaths. */
export const getAllPages = () =>
  allNodes((after) => tinaClient().queries.pageConnection({ after }), 'pageConnection')

/**
 * Site-wide content the owner edits once.
 *
 * "Why Choose" and the booking CTA live here rather than on each page, so they
 * are not duplicated into every page as markup. Fetched by the layout, so no
 * page can omit or duplicate them.
 */
/** `queries`: any generated client's queries (the island passes the Worker's
    database client); defaults to the HTTP client used at build time. */
export const getSettings = async (queries: any = tinaClient().queries) => {
  try {
    const res = await queries.settings({ relativePath: 'index.json' })
    return res.data.settings
  } catch {
    return null
  }
}

/** Ordered by the `order` field; the owner decides the sequence, not the filesystem. */
export const getLocations = async (queries: any = tinaClient().queries) => {
  if (!queries.locationConnection) return [] // the Locations module is not installed
  return (await allNodes((after) => queries.locationConnection({ after }), 'locationConnection'))
    .sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99))
}

/** One blog post, with the metadata the editing bridge needs. */
export const getPost = (relativePath: string, origin?: string) =>
  requestWithMetadata(tinaClient(origin).queries.post({ relativePath }))

/** Every post, newest first. */
export const getAllPosts = async (queries: any = tinaClient().queries) => {
  if (!queries.postConnection) return [] // the Posts module is not installed
  return (await allNodes((after) => queries.postConnection({ after }), 'postConnection'))
    .sort((a: any, b: any) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
}

/** One team member, with the metadata the editing bridge needs. */
export const getTeamMember = (relativePath: string, origin?: string) =>
  requestWithMetadata(tinaClient(origin).queries.team({ relativePath }))

/** True when a rich-text value holds any words — an empty editor still sends a root node. */
export const hasText = (node: any): boolean =>
  !!node && ((typeof node.text === 'string' && node.text.trim() !== '') ||
    (Array.isArray(node.children) && node.children.some(hasText)))

export const getTeam = async () => {
  if (!(tinaClient().queries as any).teamConnection) return [] // the Team module is not installed
  return (await allNodes((after) => tinaClient().queries.teamConnection({ after }), 'teamConnection'))
    .sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99))
}
