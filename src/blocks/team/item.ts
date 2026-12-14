import type { ItemInfo } from '../types'

/** Team: the people collection, a profile page for each person with career
    text (flat URLs, or under site.config.json `team.path`), and the cards the
    Team section and profiles share. Profiles open with the Hero and end with
    the booking panel's buttons. */
export const item: ItemInfo = { kind: 'module', name: 'team', siteData: ['settings', 'locations'], requires: ['hero'] }
