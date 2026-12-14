import type { TinaField } from 'tinacms'
import { toneLabel } from './editor'

/*
 * Schema helpers that library sections share (core). No .astro imports: Tina's
 * build bundles this file. Moved verbatim from tina/collections/blocks.ts.
 *
 * Page sections: most pages on a small business site share one spine —
 * heading, one or two body sections, CTA, FAQ — differing only in the middle.
 * So there is ONE page type with interchangeable sections rather than a
 * template per kind of page, which means another site needs a new
 * section, not a new template.
 *
 * `itemProps` is set on every list so the CMS shows the item's own words in the
 * collapsed row. Without it an editor sees "Item 1, Item 2, Item 3" and has to
 * open each one to find anything.
 */

/**
 * Background colour for a section.
 *
 * A page is a sequence of coloured bands rather than one white page, and
 * that sequence carries the brand as much as the palette does. It belongs to
 * the block so an owner can re-order sections without the colours going wrong,
 * and so another site's progression is content rather than a code change.
 */
export const toneField: TinaField = {
  type: 'string',
  name: 'tone',
  label: 'Background',
  // The names are this site's (site.config.json editor.toneLabels); these are
  // the defaults. tokens.css decides what each looks like.
  options: [
    { value: 'white', label: toneLabel('white', 'White') },
    { value: 'cream', label: toneLabel('cream', 'Cream') },
    { value: 'mint', label: toneLabel('mint', 'Pale mint') },
    { value: 'tan', label: toneLabel('tan', 'Gold') },
    { value: 'dark', label: toneLabel('dark', 'Dark green') },
  ],
}

/**
 * Curved top edge, overlapping the section above.
 *
 * A page may use this on some boundaries only, not every one, so it is a
 * per-section choice rather than something derived automatically.
 */
export const waveField: TinaField = {
  type: 'boolean',
  name: 'wave',
  label: 'Curved top edge',
}

/**
 * A gentler two-hump curve, in the section's own colour. A section may want it
 * top and bottom, top only or not at all, so on a Text section it is a choice.
 */
export const softEdgesField: TinaField = {
  type: 'string',
  name: 'softEdges',
  label: 'Soft curved edges',
  options: [
    { value: 'none', label: 'None' },
    { value: 'top', label: 'Top' },
    { value: 'bottom', label: 'Bottom' },
    { value: 'both', label: 'Top and bottom' },
  ],
}

/**
 * Body copy is ALWAYS rich text, never a plain string.
 *
 * Pages link out of ordinary sentences — a service named inside a card, a
 * research citation inside an FAQ answer — and a string field silently drops
 * those. Plain strings are for headings, labels and
 * buttons; anything that reads as prose gets this.
 */
export const proseField = (name: string, label: string, description?: string): TinaField => ({
  type: 'rich-text',
  name,
  label,
  ...(description ? { description } : {}),
})

/**
 * A row label for the CMS list, from a field that may be rich text.
 *
 * Headings are rich text (an object tree), and the CMS renders `itemProps`
 * labels as React children, so passing the object straight through throws
 * "Objects are not valid as a React child" and unmounts the whole editor —
 * which shows as "Could not load the editor" or a sidebar with no form.
 */
export function labelText(value: unknown, fallback: string): string {
  const words: string[] = []
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    const n = node as { text?: unknown; children?: unknown }
    if (typeof n.text === 'string') words.push(n.text)
    if (Array.isArray(n.children)) n.children.forEach(walk)
  }
  if (typeof value === 'string') words.push(value)
  else walk(value)
  return words.join('').trim() || fallback
}

/**
 * A section heading, as rich text limited to bold.
 *
 * Headings pair a light face with a bold run, and which part is bold moves
 * around — "ADVANTAGES OF **OUR SERVICE**" but "**WHY CHOOSE** US" — so it
 * has to be authored. The toolbar is
 * cut to bold alone; a list or an image inside a section heading is nonsense.
 */
export const headingField = (label = 'Heading', name = 'heading'): TinaField => ({
  type: 'rich-text',
  name,
  label,
  description: 'Select words and press Cmd/Ctrl+B to set them in the bold face.',
  overrides: { toolbar: ['bold'] },
})

/** A rich-text value with nothing in it but empty paragraphs. The editor
    writes an empty leaf two ways: `{type:'text', text:''}` as it mounts, and
    `{text:''}` after typing and clearing. */
const isBlankRichText = (value: any): boolean =>
  value?.type === 'root' && Array.isArray(value.children) && value.children.length > 0 &&
  value.children.every((node: any) =>
    node?.type === 'p' && Array.isArray(node.children) &&
    node.children.every((leaf: any) => leaf?.text === '' && (leaf.type === undefined || leaf.type === 'text')))

/**
 * Keeps an empty rich-text field from making a page open "changed".
 *
 * A field left out of the file loads as an empty document. Tina's editor
 * replaces that with one empty paragraph as it mounts, and the form compares
 * the two as JSON, so Save lit up on every page that had left an optional
 * heading or introduction blank (seen in the form's
 * dirtyFields: initial `{"type":"root","children":[]}`, then one empty `p`).
 * This turns "nothing but empty paragraphs" back into the empty document.
 */
export const emptyRichText = (value: any) =>
  isBlankRichText(value) ? { ...value, children: [] } : value

/** Applies emptyRichText to every rich-text field of a collection, template or
    object, however deeply nested. A field's own `ui.parse` is kept. */
export const cleanRichText = <T extends { fields?: any[]; templates?: any[] }>(node: T): T => ({
  ...node,
  ...(node.templates ? { templates: node.templates.map((t) => (typeof t === 'string' ? t : cleanRichText(t))) } : {}),
  ...(node.fields ? {
    fields: node.fields.map((field) => {
      const f = field.fields || field.templates ? cleanRichText(field) : field
      return f.type === 'rich-text' && !f.ui?.parse ? { ...f, ui: { ...f.ui, parse: emptyRichText } } : f
    }),
  } : {}),
})

/**
 * Repeats the booking button and phone number from Site Settings. A toggle, not
 * fields, so the wording and the number stay edited in one place.
 */
export const actionsField: TinaField = {
  type: 'boolean',
  name: 'showActions',
  label: 'Show booking button and phone number',
}

/** An optional photo shown beside the section's words. */
export const sectionImage: TinaField[] = [
  { type: 'image', name: 'image', label: 'Photo (optional)' },
  {
    type: 'string',
    name: 'imageAlt',
    label: 'Photo description',
    description: 'What the photo shows, for screen readers. Leave empty if it is purely decorative.',
  },
]

/** Lowercase, hyphenated. Tina slugifies but does not lowercase. */
export const slugParse = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Shared SEO fields. Every page and post needs these; no page should be without. */
export const seoFields = [
  {
    type: 'string' as const,
    name: 'metaTitle',
    label: 'Search engine title',
    description: 'Shown in Google results. Around 60 characters.',
  },
  {
    type: 'string' as const,
    name: 'metaDescription',
    label: 'Search engine description',
    description: 'The grey text under the title in Google. Around 155 characters.',
    ui: { component: 'textarea' },
  },
]
