/**
 * The registry's schema-side logic (core). The generated registry.schema.ts
 * lists the installed items (src/blocks/installed.json, in order) and hands
 * them here. Schema-safe: no .astro imports, because Tina's build bundles it.
 */
import type { Collection, Template, TinaField } from 'tinacms'
import type { ItemInfo } from '../types'
import { editorConfig, itemLabel, tailorItem } from './editor'

/** One installed item: its item.ts and the exports of its schema.ts. */
export interface InstalledItem {
  item: ItemInfo
  schema?: {
    template?: Template
    fields?: TinaField[]
    settingsFields?: TinaField[]
    collection?: Collection
  }
}

/** A section under this site's name for it (editor.items.<name>.label): in the
    "Add section" list, and in the page's rows wherever the row would have
    shown the section's own name (its fallback when it has no heading). */
function renamed(name: string, template: Template): Template {
  const original = template.label as string
  const label = itemLabel(name, original)
  if (label === original) return template
  const itemProps = (template.ui as any)?.itemProps
  return {
    ...template,
    label,
    ui: {
      ...(template.ui as any),
      itemProps: (item: any) => {
        const props = itemProps?.(item) ?? {}
        return { ...props, label: props.label === original || props.label === undefined ? label : props.label }
      },
    },
  } as Template
}

export function buildSchemaRegistry(untailored: InstalledItem[]) {
  // This site's editor (site.config.json editor.items, core/editor.ts).
  for (const name of Object.keys(editorConfig.items ?? {})) {
    if (!untailored.some((i) => i.item.name === name)) throw new Error(`site.config.json editor.items: "${name}" is not installed`)
  }
  const installed: InstalledItem[] = untailored.map(({ item, schema }) => {
    if (!schema) return { item }
    const t = tailorItem(item.name, {
      template: schema.template?.fields as TinaField[] | undefined,
      fields: schema.fields,
      settingsFields: schema.settingsFields,
    })
    return {
      item,
      schema: {
        ...schema,
        template: schema.template && renamed(item.name, { ...schema.template, fields: t.template as any }),
        fields: t.fields,
        settingsFields: t.settingsFields,
      },
    }
  })
  const items = installed.map((i) => i.item)
  if (new Set(items.map((i) => i.name)).size !== items.length) throw new Error('registry: two items share a name')
  for (const i of items) {
    for (const r of i.requires ?? []) {
      if (!items.some((other) => other.name === r)) throw new Error(`registry: "${i.name}" requires "${r}", which is not installed (npm run block add ${r})`)
    }
  }
  const sections = installed.filter((i) => i.item.kind === 'section')
  for (const s of sections) {
    if (!s.schema?.template) throw new Error(`registry: section "${s.item.name}" has no template in its schema.ts`)
    if (s.schema.template.name !== s.item.name) throw new Error(`registry: item "${s.item.name}" has template "${s.schema.template.name}"`)
  }
  const pageParts = (position: 'before' | 'after') =>
    installed.filter((i) => i.item.kind === 'pagePart' && i.item.position === position).flatMap((i) => i.schema?.fields ?? [])
  return {
    items,
    /** Site data the installed items declare, so the page and the editor's
        island preview can both supply it. */
    siteDataNeeded: [...new Set(items.flatMap((i) => i.siteData ?? []))],
    /** Sections, in the editor's "Add section" order. */
    sectionTemplates: sections.map((s) => s.schema!.template!),
    /** Page fields page parts add before the sections field (the hero's). */
    pageFieldsBefore: pageParts('before'),
    /** Page fields page parts add after the sections field, in the editor's
        order (not the order they render in: `order` in item.ts). */
    pageFieldsAfter: pageParts('after'),
    /** Collections the installed modules add, between Pages and Site Settings. */
    moduleCollections: installed.flatMap((i) => (i.item.kind === 'module' && i.schema?.collection ? [i.schema.collection] : [])),
    /** Site Settings fields that installed items add after the core ones. */
    settingsFieldsFromItems: installed.flatMap((i) => i.schema?.settingsFields ?? []),
  }
}
