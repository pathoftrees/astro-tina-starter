import type { Template } from 'tinacms'
import { toneField, waveField, proseField, labelText, headingField } from '../core/fields'

export const template: Template = {
  name: 'linkGrid',
  label: 'Link grid',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Link grid') }) },
  fields: [
    headingField(),
    {
      type: 'object',
      name: 'items',
      label: 'Links',
      list: true,
      ui: { itemProps: (item) => ({ label: item?.title || 'Link' }) },
      fields: [
        { type: 'string', name: 'title', label: 'Title' },
        proseField('blurb', 'Short description'),
        { type: 'string', name: 'href', label: 'Links to' },
        { type: 'image', name: 'image', label: 'Image (optional)' },
      ],
    },
    toneField,
    waveField,
  ],
}
