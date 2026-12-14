import type { Template } from 'tinacms'
import { toneField, waveField, proseField, labelText, headingField, actionsField } from '../core/fields'

/**
 * Numbered white cards — "01. A first reason" on an About page, or the steps
 * of a process.
 *
 * Kept separate from Benefits rather than merged into a styled list: "Add a
 * numbered process" is legible to a non-technical owner in a way that "add a
 * list, then set style to numbered" is not. The numbers come from the order of
 * the cards, so re-ordering never leaves "02" above "01".
 *
 * One block with two arrangements rather than two blocks, because both pages
 * use the same card: a row under the heading,
 * or a staggered grid beside it.
 */
export const template: Template = {
  name: 'numberedSteps',
  label: 'Numbered cards',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Numbered cards') }) },
  fields: [
    headingField(),
    proseField('intro', 'Introduction', 'Sits beside the heading on wide screens.'),
    {
      type: 'object',
      name: 'steps',
      label: 'Cards',
      list: true,
      ui: { itemProps: (item) => ({ label: item?.title || 'Card' }) },
      fields: [
        { type: 'string', name: 'title', label: 'Title' },
        proseField('description', 'Text'),
        { type: 'image', name: 'icon', label: 'Icon (optional)' },
      ],
    },
    {
      type: 'string',
      name: 'arrangement',
      label: 'Arrangement',
      options: [
        { value: 'row', label: 'In a row under the heading' },
        { value: 'beside', label: 'Beside the heading' },
      ],
    },
    /**
     * The same staggered cards with an icon and no number, the right column
     * lower rather than higher.
     */
    { type: 'boolean', name: 'hideNumbers', label: 'Hide the numbers' },
    actionsField,
    toneField,
    waveField,
  ],
}
