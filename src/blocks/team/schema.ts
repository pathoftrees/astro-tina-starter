import type { Collection, TinaField } from 'tinacms'
import { headingField, seoFields, slugParse } from '../core/fields'
import { urlFor } from '../core/urls'

export const collection: Collection = {
  name: 'team',
  label: 'Team',
  path: 'content/team',
  format: 'md',
  ui: {
    filename: { parse: slugParse },
    // Flat, like pages: /dr-jane-citizen/, matching the menu.
    router: ({ document }) => urlFor('team', document, { trailingSlash: false }),
  },
  fields: [
    { type: 'string', name: 'name', label: 'Full name', isTitle: true, required: true,
      description: 'The name as it should appear on the site, e.g. "Jane Citizen".' },
    { type: 'string', name: 'role', label: 'Role', description: 'Their job title, as it appears on their card.' },
    // Never invent qualifications: leave blank until the person supplies them.
    { type: 'string', name: 'qualifications', label: 'Qualifications',
      description: 'Exactly as the person provides them. Leave blank if unknown.' },
    { type: 'image', name: 'photo', label: 'Photo' },
    /**
     * The short paragraph on a team card. Separate from the full bio because
     * a card carries its own shorter text, not the profile's opening.
     * Rich text, so a summary can link to a service page.
     */
    { type: 'rich-text', name: 'summary', label: 'Short introduction',
      description: 'Shown on team cards across the site.' },
    {
      type: 'boolean',
      name: 'isFeaturedPerson',
      label: 'Show with the team on profile pages',
      description: 'Listed among "our team" on every profile page. A profile page of their own appears once the Career text below is filled in.',
    },
    { type: 'number', name: 'order', label: 'Order', description: 'Lower numbers appear first.' },

    /*
     * ---- Profile page ------------------------------------------------------
     * Fixed fields rather than blocks (a design decision): every profile has the
     * same four sections, so an owner fills in
     * boxes and cannot break the layout. A person gets a profile page when the
     * career text below is filled in; until then they appear as a card only.
     */
    { type: 'image', name: 'heroImage', label: 'Profile banner photo' },
    { type: 'rich-text', name: 'intro', label: 'Profile introduction',
      description: 'Beside the name at the top of the profile.' },
    { type: 'rich-text', name: 'careerHeading', label: 'Career heading',
      description: 'Select words and press Cmd/Ctrl+B to set them in the bold face.',
      overrides: { toolbar: ['bold'] } },
    { type: 'rich-text', name: 'careerLead', label: 'Career lead paragraph',
      description: 'The larger opening sentence of the career section.' },
    { type: 'rich-text', name: 'bio', label: 'Career', isBody: true,
      description: 'Fill this in to give the person a profile page.' },
    { type: 'image', name: 'careerPhoto', label: 'Career photo' },
    { type: 'string', name: 'careerPhotoAlt', label: 'Career photo description',
      description: 'What the photo shows, for screen readers.' },
    { type: 'rich-text', name: 'personHeading', label: 'Second section heading',
      description: 'Select words and press Cmd/Ctrl+B to set them in the bold face.',
      overrides: { toolbar: ['bold'] } },
    { type: 'rich-text', name: 'personBody', label: 'Second section text' },
    { type: 'object', name: 'seo', label: 'Search engines', fields: seoFields },
  ],
}

/** Its Site Settings field: the heading over the rest of the team on a profile. */
export const settingsFields: TinaField[] = [
  headingField('Heading above the team on each profile page', 'profileTeamHeading'),
]
