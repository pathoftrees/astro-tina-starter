/** The editor's preview of a team member's profile. */
import { documentIsland } from '../../lib/island-helpers'
import TeamProfile from './TeamProfile.astro'

export const island = documentIsland('team', TeamProfile)
