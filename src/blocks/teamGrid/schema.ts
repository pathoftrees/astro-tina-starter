import type { Template } from 'tinacms'
import { toneField, waveField, labelText, headingField, actionsField } from '../core/fields'

/**
 * Cards for chosen team members, drawn from the Team collection.
 *
 * The people are PICKED, not filtered: a page may show any few of the
 * people, and no rule ("featured only", "everyone") produces that.
 * Each card is a reference, so a name or qualification is edited once on the
 * person and changes on every page that shows them.
 *
 * A list of objects holding one reference, because Tina's reference field
 * cannot itself be a list — its type only allows `list` to be undefined or
 * false (@tinacms/schema-tools, ReferenceField).
 */
export const template: Template = {
  name: 'teamGrid',
  label: 'Team',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Team') }) },
  fields: [
    headingField(),
    {
      type: 'object',
      name: 'members',
      label: 'People',
      list: true,
      fields: [
        { type: 'reference', name: 'member', label: 'Person', collections: ['team'] },
      ],
    },
    /**
     * The teamTopLayer artwork: a mint curve with a cream stripe, baked into
     * the image. It only makes sense under a mint section, not straight under
     * the hero.
     */
    { type: 'boolean', name: 'topLayer', label: 'Mint and cream curve along the top' },
    actionsField,
    toneField,
    waveField,
  ],
}
