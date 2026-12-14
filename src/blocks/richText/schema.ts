import type { Template, TinaField } from 'tinacms'
import { toneField, waveField, softEdgesField, headingField, actionsField, sectionImage } from '../core/fields'

/**
 * How the section sits on the page. A fixed choice of layouts rather than
 * free-form styling an owner can get wrong.
 */
const layoutField: TinaField = {
  type: 'string',
  name: 'layout',
  label: 'Layout',
  options: [
    { value: 'full', label: 'Full width' },
    { value: 'centred', label: 'Narrow, centred' },
    { value: 'centredText', label: 'Centred text' },
    { value: 'boxed', label: 'Inset colour box' },
    /* Long text with its own subheadings, e.g. privacy, terms and disclaimer
       pages. Typography as a blog article. */
    { value: 'article', label: 'Article (long text with subheadings)' },
  ],
}

/**
 * Which side the photo sits on in a full-width section. A page can alternate
 * photo-left and photo-right down several sections; alternating
 * automatically would break the moment an owner re-orders or removes one.
 */
const imagePositionField: TinaField = {
  type: 'string',
  name: 'imagePosition',
  label: 'Photo position',
  options: [
    { value: 'right', label: 'Right of the words' },
    { value: 'left', label: 'Left of the words' },
  ],
}

export const template: Template = {
  name: 'richText',
  label: 'Text',
  ui: { itemProps: () => ({ label: 'Text' }) },
  fields: [
    headingField('Heading (optional)'),
    /**
     * A larger line under the heading, across the full width above the words
     * and photo — e.g. a home page "Welcome to <business> in <suburb>".
     */
    {
      type: 'string',
      name: 'lead',
      label: 'Lead line (optional)',
      description: 'A larger sentence under the heading, above the words and photo.',
      ui: { component: 'textarea' },
    },
    { type: 'rich-text', name: 'body', label: 'Text' },
    ...sectionImage,
    imagePositionField,
    layoutField,
    actionsField,
    /**
     * Centres the buttons under a narrow, centred section whose paragraphs
     * stay ranged left; some pages keep them left.
     */
    { type: 'boolean', name: 'centreActions', label: 'Centre the buttons' },
    toneField,
    waveField,
    softEdgesField,
    /** A gold band with a line texture. */
    { type: 'boolean', name: 'texture', label: 'Gold line texture', description: 'For a gold background only.' },
  ],
}
