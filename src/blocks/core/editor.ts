/**
 * This site's editor, tailored (core). Every site gets the library items'
 * full set of fields; site.config.json `editor` trims and names them for
 * this site, without changing the item or any content:
 *
 *   "editor": {
 *     "toneLabels": { "white": "Page background", "dark": "Black" },
 *     "items": {
 *       "richText": {
 *         "label": "Words",
 *         "labels": { "body": "Your text" },
 *         "hide": ["showActions", "wave"],
 *         "options": { "layout": ["full", "article"] }
 *       }
 *     }
 *   }
 *
 * - toneLabels: what the background options are called here, site-wide. The
 *   stored values (white, cream, mint, tan, dark) stay; tokens.css decides
 *   what each looks like on this site.
 * - items.<name>.label: what the section is called in the editor's "Add
 *   section" list and in the page's list of sections (the stored template
 *   name never changes).
 * - items.<name>.labels: what its fields are called, { field: label }.
 * - items.<name>.hide: top-level fields left out of the form (Tina's
 *   "hidden" field: kept in the form state, so a stored value is kept and
 *   still renders, but nothing is shown).
 * - items.<name>.options: for a field with options, the values offered here;
 *   an object { value: label } also renames them.
 *
 * Schema-safe (no .astro): Tina's build bundles it. A name that does not
 * exist fails the build, so a typo cannot silently do nothing.
 */
import type { TinaField } from 'tinacms'
import siteConfig from '../../../site.config.json'

interface ItemEditorConfig {
  label?: string
  labels?: Record<string, string>
  hide?: string[]
  options?: Record<string, string[] | Record<string, string>>
}
interface EditorConfig {
  toneLabels?: Record<string, string>
  items?: Record<string, ItemEditorConfig>
}

export const editorConfig: EditorConfig = (siteConfig as any).editor ?? {}

const TONES = ['white', 'cream', 'mint', 'tan', 'dark']
for (const value of Object.keys(editorConfig.toneLabels ?? {})) {
  if (!TONES.includes(value)) throw new Error(`site.config.json editor.toneLabels: no background "${value}" (there are ${TONES.join(', ')})`)
}

/** What a background option is called on this site. */
export const toneLabel = (value: string, fallback: string) => editorConfig.toneLabels?.[value] ?? fallback

const optionValue = (o: any) => (typeof o === 'string' ? o : o.value)

/** One list of fields as this site's editor shows them. */
function tailor(item: string, config: ItemEditorConfig, fields: TinaField[]): TinaField[] {
  return fields.map((field) => {
    let f: any = field
    if (config.labels?.[f.name]) f = { ...f, label: config.labels[f.name] }
    if (config.hide?.includes(f.name)) f = { ...f, ui: { ...f.ui, component: 'hidden' } }
    const keep = config.options?.[f.name]
    if (keep) {
      if (!Array.isArray(f.options)) throw new Error(`site.config.json editor.items.${item}.options: field "${f.name}" has no options`)
      const values = Array.isArray(keep) ? keep : Object.keys(keep)
      const have = f.options.map(optionValue)
      for (const v of values) if (!have.includes(v)) throw new Error(`site.config.json editor.items.${item}.options.${f.name}: no option "${v}" (there are ${have.join(', ')})`)
      f = {
        ...f,
        options: f.options
          .filter((o: any) => values.includes(optionValue(o)))
          .map((o: any) => (Array.isArray(keep) ? o : { value: optionValue(o), label: (keep as Record<string, string>)[optionValue(o)] })),
      }
    }
    return f as TinaField
  })
}

/** An item's field lists (its section template's, its page fields, its Site
    Settings fields) as this site's editor shows them. */
export function tailorItem<T extends Record<string, TinaField[] | undefined>>(item: string, lists: T): T {
  const config = editorConfig.items?.[item]
  if (!config) return lists
  const names = Object.values(lists).flatMap((l) => (l ?? []).map((f) => f.name))
  for (const name of [...(config.hide ?? []), ...Object.keys(config.options ?? {}), ...Object.keys(config.labels ?? {})]) {
    if (!names.includes(name)) throw new Error(`site.config.json editor.items.${item}: it has no field "${name}" (it has ${names.join(', ')})`)
  }
  return Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l && tailor(item, config, l)])) as T
}

/** What a section is called in this site's editor. */
export const itemLabel = (item: string, fallback: string): string => editorConfig.items?.[item]?.label ?? fallback

