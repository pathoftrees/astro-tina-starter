import type { TinaField } from 'tinacms'

/** Its Site Settings fields: logo, link columns, socials, legal bar. */
export const settingsFields: TinaField[] = [
  { type: 'image', name: 'footerLogo', label: 'Footer logo' },
  /**
   * The footer's link columns. Editable here rather than hardcoded, because
   * content living in a component is the thing this whole architecture is
   * selling against — and because a different footer is then an edit,
   * not a code change.
   *
   * Each group's heading can be a link too, so it carries an
   * optional href. They are marked up as plain text, NOT <h2>: eight footer
   * link labels as second-level headings is half the heading outline of
   * every page.
   */
  {
    type: 'object',
    name: 'footerGroups',
    label: 'Footer link columns',
    list: true,
    ui: { itemProps: (item) => ({ label: item?.heading || 'Column' }) },
    fields: [
      { type: 'string', name: 'heading', label: 'Column heading' },
      { type: 'string', name: 'href', label: 'Heading links to (optional)' },
      {
        type: 'object',
        name: 'links',
        label: 'Links',
        list: true,
        ui: { itemProps: (item) => ({ label: item?.label || 'Link' }) },
        fields: [
          { type: 'string', name: 'label', label: 'Label' },
          { type: 'string', name: 'href', label: 'Links to' },
        ],
      },
    ],
  },
  {
    type: 'object',
    name: 'socialLinks',
    label: 'Social links',
    list: true,
    ui: { itemProps: (item) => ({ label: item?.platform || 'Social' }) },
    fields: [
      {
        type: 'string',
        name: 'platform',
        label: 'Platform',
        options: [
          { value: 'facebook', label: 'Facebook' },
          { value: 'instagram', label: 'Instagram' },
        ],
      },
      { type: 'string', name: 'href', label: 'Links to' },
    ],
  },
  {
    type: 'object',
    name: 'legalLinks',
    label: 'Legal links',
    list: true,
    ui: { itemProps: (item) => ({ label: item?.label || 'Link' }) },
    fields: [
      { type: 'string', name: 'label', label: 'Label' },
      { type: 'string', name: 'href', label: 'Links to' },
    ],
  },
  { type: 'string', name: 'copyright', label: 'Copyright line' },
]
