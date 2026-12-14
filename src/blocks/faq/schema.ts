import type { TinaField } from 'tinacms'
import { headingField } from '../core/fields'

/*
 * A page part, not a section. FAQs go last on a page, they are high-value
 * content for local search, and as page fields they cannot be accidentally
 * deleted or buried mid-page.
 */

/** The heading and the questions: also on blog posts (the Posts module). */
export const questionFields: TinaField[] = [
  {
    ...headingField('Heading above the questions'),
    name: 'faqHeading',
  },
  {
    type: 'object',
    name: 'faqs',
    label: 'Frequently asked questions',
    list: true,
    ui: { itemProps: (item) => ({ label: item?.question || 'Question' }) },
    fields: [
      { type: 'string', name: 'question', label: 'Question' },
      { type: 'rich-text', name: 'answer', label: 'Answer' },
    ],
  },
]

export const fields: TinaField[] = [
  ...questionFields,
  /* The white questions section curves up into the section above it. */
  { type: 'boolean', name: 'faqWave', label: 'Curved top edge above the questions' },
]
