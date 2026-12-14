import type { Template } from 'tinacms'
import { toneField, waveField, labelText, headingField } from '../core/fields'

/** A photo gallery: photos in a row, stacked on a phone. */
export const template: Template = {
  name: 'gallery',
  label: 'Photo gallery',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Photo gallery') }) },
  fields: [
    headingField(),
    {
      type: 'object',
      name: 'images',
      label: 'Photos',
      list: true,
      ui: { itemProps: (item) => ({ label: item?.alt || 'Photo' }) },
      fields: [
        { type: 'image', name: 'image', label: 'Photo' },
        {
          type: 'string',
          name: 'alt',
          label: 'Photo description',
          description: 'What the photo shows, for screen readers.',
        },
      ],
    },
    toneField,
    waveField,
  ],
}
