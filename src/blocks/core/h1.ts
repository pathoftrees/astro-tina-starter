/**
 * One h1 per page. Schema-safe: no .astro
 * imports, because the editor's Plain toggle validates with it.
 *
 * Where a page's h1 comes from:
 * - not Plain: the hero always renders one (its heading, or the page title);
 * - Plain: the first section's declared h1 field (ItemInfo.h1Field), if filled;
 * - else an h1 inside any rich text on the page (a "# Title" line);
 * - else none: the page renders a visually hidden h1 from its title and the
 *   build warns. A failed build is a failed Publish, so a missing h1 never fails
 *   it; two h1s (only code can cause that) do, in scripts/check-h1.mjs.
 */
import { items } from '../registry.schema'

const h1FieldByTemplate: Record<string, string> = Object.fromEntries(
  items.filter((i) => i.kind === 'section' && i.h1Field).map((i) => [i.name.toLowerCase(), i.h1Field as string]),
)

/** A block's template name, from editor values (_template) or query data (__typename). */
const templateOf = (block: any): string =>
  String(block?._template ?? String(block?.__typename ?? '').replace(/^PageBlocks/, '')).toLowerCase()

const hasWords = (v: any): boolean =>
  typeof v === 'string' ? v.trim() !== '' :
  !!v && typeof v === 'object' && ((typeof v.text === 'string' && v.text.trim() !== '') ||
    (Array.isArray(v.children) && v.children.some(hasWords)))

/** True if a rich-text tree (or anything containing one) has an h1 node. */
export const hasRichTextH1 = (node: any, depth = 0): boolean => {
  if (!node || typeof node !== 'object' || depth > 60) return false
  if (Array.isArray(node)) return node.some((n) => hasRichTextH1(n, depth + 1))
  if (node.type === 'h1') return true
  return Object.values(node).some((v) => hasRichTextH1(v, depth + 1))
}

export type H1Source = 'hero' | 'section' | 'richText' | null

export function h1Source(page: any): H1Source {
  if (!page?.plain) return 'hero'
  const first = (page.blocks ?? [])[0]
  const field = first && h1FieldByTemplate[templateOf(first)]
  if (field && hasWords(first[field])) return 'section'
  if (hasRichTextH1(page.blocks)) return 'richText'
  return null
}
