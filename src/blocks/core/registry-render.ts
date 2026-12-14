/**
 * The registry's render-side logic (core): the generated registry.render.ts
 * hands it the installed items' components, by item name.
 */
import type { ItemInfo } from '../types'

export interface Part { name: string; kind: string; Component: any; hiddenOnPlain: boolean }

export function buildRenderRegistry(items: ItemInfo[], components: Record<string, any>) {
  for (const i of items) {
    if (!(i.name in components)) throw new Error(`registry: item "${i.name}" has no entry in registry.render.ts (npm run block regen)`)
  }
  const part = (i: ItemInfo): Part => ({ name: i.name, kind: i.kind, Component: components[i.name], hiddenOnPlain: !!i.hiddenOnPlain })
  const byOrder = (a: ItemInfo, b: ItemInfo) => (a.order ?? 0) - (b.order ?? 0)
  const partsAt = (position: 'before' | 'after') =>
    items.filter((i) => (i.kind === 'pagePart' || i.kind === 'sitePart') && i.position === position).sort(byOrder).map(part)
  const slotParts = (slot: 'header' | 'footer') =>
    items.filter((i) => i.kind === 'sitePart' && i.slot === slot).sort(byOrder).map(part)
  return {
    /** Section components, keyed by the lower-cased template name that the
        section renderer derives from each block's __typename. */
    librarySections: Object.fromEntries(
      items.filter((i) => i.kind === 'section').map((i) => [i.name.toLowerCase(), components[i.name]]),
    ) as Record<string, any>,
    /** Page and site parts rendered before the sections, in their declared order. */
    partsBefore: partsAt('before'),
    /** Page and site parts rendered after the sections, in their declared order. */
    partsAfter: partsAt('after'),
    /** Site parts the layout renders in its header and footer slots. */
    headerParts: slotParts('header'),
    footerParts: slotParts('footer'),
  }
}
