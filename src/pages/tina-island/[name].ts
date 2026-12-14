import type { APIRoute } from 'astro'
import { experimental_createIslandRoute } from '@tinacms/astro/experimental'
import { islands } from '../../lib/islands'

// The ONLY on-demand route in the build. Everything else prerenders, which is
// what keeps Sharp image optimisation in play — see astro.config.mjs.
export const prerender = false
export const ALL: APIRoute = experimental_createIslandRoute(islands)
