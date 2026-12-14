import type { Template } from 'tinacms'
import { toneField, waveField, softEdgesField, labelText, headingField } from '../core/fields'

export const template: Template = {
  name: 'locations',
  label: 'Locations',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Locations') }) },
  fields: [headingField('Heading (optional)'), toneField, waveField, softEdgesField],
}
