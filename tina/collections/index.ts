import type { Collection } from 'tinacms'
import { cleanRichText, headingField, seoFields, slugParse } from '../../src/blocks/core/fields'
import { sectionTemplates, pageFieldsBefore, pageFieldsAfter, settingsFieldsFromItems, moduleCollections } from '../../src/blocks/registry.schema'
import { h1Source } from '../../src/blocks/core/h1'
import { urlFor } from '../../src/blocks/core/urls'

export const pageCollection: Collection = {
  name: 'page',
  label: 'Pages',
  path: 'content/pages',
  format: 'md',
  ui: {
    filename: { parse: slugParse },
    router: ({ document }) => urlFor('page', document, { trailingSlash: false }),
  },
  fields: [
    { type: 'string', name: 'title', label: 'Page name', isTitle: true, required: true,
      description: 'Used in menus and lists. Not necessarily the heading on the page.' },

    /**
     * A page with none of the site's surroundings: no header, footer, top
     * banner or booking panel, only its sections: a landing page, a one-page
     * profile, or a document linked to directly. Only a Profile section, placed first, renders its name as
     * the page's h1; every other section keeps an h2, so a Plain page otherwise
     * needs its h1 in its content (e.g. "# Title" in a Text section). See
     * src/blocks/core/h1.ts.
     */
    { type: 'boolean', name: 'plain', label: 'Plain page',
      description: 'No header, footer, top banner or booking panel: only the sections below. The header and footer change once the site is published.',
      ui: {
        // One h1 per page (core/h1.ts): without the top banner, the page's main
        // heading has to come from its content.
        validate: (value: any, allValues: any) =>
          value && !h1Source({ ...allValues, plain: true })
            ? 'A plain page has no top banner, so its main heading must come from the page: put a Profile section (with a name) first, or start a Text section with a Heading 1 line.'
            : undefined,
      } },
    /**
     * Left out of the sitemap, so nothing on the site advertises it. Not
     * robots.txt: a Disallow line there would publish the address to anyone
     * who reads the file. Every page already carries noindex until launch.
     */
    { type: 'boolean', name: 'unlisted', label: 'Unlisted',
      description: 'Left out of the sitemap. Anyone with the link can still open it: this hides a page, it does not make it private.' },

    // The hero's fields come from the Hero page part (src/blocks/hero/schema.ts).
    ...pageFieldsBefore,

    {
      type: 'object',
      name: 'blocks',
      label: 'Page sections',
      list: true,
      templates: sectionTemplates as any,
    },

    // Fields of the page parts after the sections (FAQ, latest posts, blog
    // list) come from their library items, in the registry.
    ...pageFieldsAfter,

    { type: 'object', name: 'seo', label: 'Search engines', fields: seoFields },
  ],
}

/**
 * Edited once, appears everywhere.
 *
 * Words that appear on every page, such as a booking call to action, live
 * here once rather than being repeated in each page's markup, so changing
 * them is one edit.
 */
export const settingsCollection: Collection = {
  name: 'settings',
  label: 'Site settings',
  path: 'content/settings',
  format: 'json',
  ui: {
    global: true,
    allowedActions: { create: false, delete: false },
    // Opens on the 404 page, whose header, words and footer are one live
    // preview of these settings (src/pages/404.astro).
    router: () => '/404',
  },
  fields: [
    { type: 'string', name: 'businessName', label: 'Business name' },
    { type: 'string', name: 'bookingUrl', label: 'Booking link',
      description: 'Where the Book Appointment buttons go.' },
    /** The "page not found" page (src/pages/404.astro). */
    { ...headingField('"Page not found" heading'), name: 'notFoundHeading' },
    { type: 'rich-text', name: 'notFoundBody', label: '"Page not found" text',
      description: 'Shown when someone follows a broken or mistyped link. Add a link to a page that helps.' },
    // Fields of the installed items (team, posts, booking panel, payment
    // options, header, footer) come from the registry.
    ...settingsFieldsFromItems,
  ],
}

/** Pages and Site Settings are core; the installed modules add theirs (posts,
    team, locations) between them, in the registry's order. Every rich-text
    field gets the empty-field rule (core/fields.ts, cleanRichText). */
export const collections = [pageCollection, ...moduleCollections, settingsCollection].map(cleanRichText)
