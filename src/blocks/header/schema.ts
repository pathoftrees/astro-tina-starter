import type { TinaField } from 'tinacms'

/** Its Site Settings fields: the logo and the main menu. */
export const settingsFields: TinaField[] = [
  { type: 'image', name: 'headerLogo', label: 'Header logo' },
  /**
   * The main menu.
   *
   * The two dropdown styles look different — a white two-level flyout and a
   * cream panel of columns — but they are the same shape
   * underneath: a top item holding groups, each group holding links. One
   * model renders both, and the component picks the presentation from how
   * many groups there are, so an owner never has to choose a layout.
   */
  {
    type: 'object',
    name: 'navItems',
    label: 'Main menu',
    list: true,
    ui: { itemProps: (item) => ({ label: item?.label || 'Menu item' }) },
    fields: [
      { type: 'string', name: 'label', label: 'Label' },
      { type: 'string', name: 'href', label: 'Links to' },
      {
        type: 'object',
        name: 'groups',
        label: 'Dropdown columns',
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
    ],
  },
]
