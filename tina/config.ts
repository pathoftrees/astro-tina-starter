import { defineConfig, LocalAuthProvider } from 'tinacms'
import { collections } from './collections'
import { browserAuthProvider } from '../lib/tina-cloudflare/auth/client'
import React from 'react'
import { PublishScreen } from '../src/admin/PublishScreen'

/**
 * Spike schema — deliberately minimal. The real content model is Phase 2.
 * The point here is to prove the editing loop, not to design collections.
 */
/**
 * Registers the Publish screen in the admin's nav.
 *
 * `screen` is one of the five plugin types Tina exposes, and the only one that
 * can add a place of its own to the admin. Collections have no list-view
 * extension point, so a Publish button cannot be added to the Pages list —
 * a dedicated screen is both what the API allows and, as it turns out, a better
 * fit: it answers "what am I about to put live?" rather than just offering a
 * button.
 */
const cmsCallback = (cms: any) => {
  cms.plugins.add({
    __type: 'screen',
    name: 'Publish',
    layout: 'fullscreen',
    navCategory: 'Site',
    Icon: () =>
      React.createElement(
        'svg',
        { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2 },
        React.createElement('path', { d: 'M12 19V5M5 12l7-7 7 7', strokeLinecap: 'round', strokeLinejoin: 'round' })
      ),
    Component: PublishScreen,
  })
  return cms
}

export default defineConfig({
  cmsCallback,

  // Without this, Tina defaults to TinaCloudAuthProvider and the admin shows a
  // TinaCloud OAuth screen for an account that does not exist. Chosen by
  // hostname at runtime, NOT by a build flag — see lib/tina-cloudflare/auth/client.ts.
  authProvider: browserAuthProvider(LocalAuthProvider),

  // ALWAYS the deployed API, never a build-flag branch.
  //
  // This value is baked into the admin's browser bundle, and `npm run build`
  // (which produces dist/ for deployment) sets TINA_PUBLIC_IS_LOCAL=true. A
  // branch here therefore shipped an admin pointing at TinaCloud and
  // localhost:4001 — "GetCollection failed: Failed to fetch" — because the
  // command that builds for deployment is the one that looks local.
  //
  // Prerendering still needs an ABSOLUTE url (Node has no origin to resolve a
  // relative one against). That is handled where it belongs, at the point of
  // use: src/lib/tina-client.ts substitutes the local datalayer when the baked
  // value is relative.
  contentApiUrlOverride: '/api/tina/gql',

  build: {
    outputFolder: 'admin',
    publicFolder: 'public',
  },

  // The owner sees this history. "Updated content/pages/home.md" reads better
  // than a wall of identical "Edited with TinaCMS" entries.
  media: {
    /**
     * Tina's built-in repo-based store (`media.tina`) throws
     * E_SELF_HOSTED_MEDIA when self-hosting — it is served by TinaCloud's
     * assets API. This is our replacement: same idea, images committed to the
     * repository, but through our own media route.
     *
     * Keeping images in git is deliberate. It is what allows Astro to optimise
     * them with Sharp at build time (WebP/AVIF, srcset), which is load-bearing
     * at ~80% mobile traffic. An external store would hand us remote URLs and
     * cost us that.
     */
    loadCustomStore: async () => {
      const { RepoMediaStore } = await import('../lib/tina-cloudflare/media/client')
      return RepoMediaStore
    },
  },

  schema: { collections },
})
