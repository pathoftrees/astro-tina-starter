/**
 * Team profile pages. Profiles share the flat URL space with pages
 * (/dr-jane-citizen/, matching the menu) unless site.config.json sets
 * `team.path`. A person gets one once their career text is filled in, the
 * same rule that shows READ MORE on their card, so no card can link to a
 * profile that does not exist.
 */
import { getTeam, getTeamMember, hasText } from '../../lib/data'
import { slugFor, urlFor } from '../core/urls'
import type { ItemPaths } from '../core/render'

const withProfile = async () => (await getTeam()).filter((m: any) => hasText(m.bio))

export const paths: ItemPaths = {
  kind: 'team',
  paths: async () =>
    (await withProfile()).map((m: any) => ({
      params: { slug: slugFor('team', m) },
      props: { kind: 'team', relativePath: m._sys.relativePath },
    })),
  sitemap: async () => (await withProfile()).map((m: any) => ({ path: urlFor('team', m), priority: '0.6' })),
  load: async (relativePath, { businessName }) => {
    const [res, team] = await Promise.all([getTeamMember(relativePath), getTeam()])
    const person = res.data.team
    return {
      title: person.seo?.metaTitle ?? `${person.name} | ${businessName}`,
      description: person.seo?.metaDescription ?? undefined,
      // Everyone else shown with the team, in team order.
      props: { person, others: team.filter((m: any) => m.isFeaturedPerson && m._sys.relativePath !== relativePath) },
    }
  },
}
