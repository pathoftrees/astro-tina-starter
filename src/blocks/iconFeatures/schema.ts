import type { Template } from 'tinacms'
import { toneField, waveField, softEdgesField } from '../core/fields'

/**
 * A row of icons with a short label each, e.g. under a home page hero.
 * The three columns step down 120px each at desktop.
 */
export const template: Template = {
  name: 'iconFeatures',
  label: 'Icon row',
  ui: { itemProps: () => ({ label: 'Icon row' }) },
  fields: [
    {
      type: 'object',
      name: 'items',
      label: 'Features',
      list: true,
      ui: { itemProps: (item) => ({ label: item?.title || 'Feature' }) },
      fields: [
        { type: 'image', name: 'icon', label: 'Icon' },
        { type: 'string', name: 'title', label: 'Label' },
      ],
    },
    toneField,
    waveField,
    softEdgesField,
  ],
}
