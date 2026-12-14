/**
 * Core helpers that library items' .astro components share. Render side only
 * (imports .astro), so never imported by an item's schema.ts or item.ts.
 */
import type { CustomComponentsMap } from '@tinacms/astro/types'
import { tinaField } from '@tinacms/astro/tina-field'
import ContentImage from '../../components/ContentImage.astro'

/** Images inside rich text go through ContentImage (build-time optimised). */
export const richTextComponents: CustomComponentsMap = { img: ContentImage }

/** True when a rich-text tree has any visible words. An empty editor still
    sends a root node. */
export const hasText = (node: any): boolean =>
  !!node && ((typeof node.text === 'string' && node.text.trim() !== '') ||
    (Array.isArray(node.children) && node.children.some(hasText)))

/** The words of a rich-text tree as one line of plain text, for structured
    data (an FAQ answer, an article summary). */
export const plainText = (node: any): string => {
  const words = (n: any): string =>
    !n ? '' : typeof n.text === 'string' ? n.text : Array.isArray(n.children) ? n.children.map(words).join(n.type === 'root' || n.type === 'ul' || n.type === 'ol' ? ' ' : '') : ''
  return words(node).replace(/\s+/g, ' ').trim()
}

/** Structured data for an inline <script type="application/ld+json">. `<` is
    escaped so that no words from the CMS can close the script tag. */
export const jsonLd = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c')

/** The site's own address for a path, or nothing while site.config.json
    still holds the starter's placeholder. Structured data needs full URLs. */
export const absoluteUrl = (siteUrl: string | undefined, path = '/'): string | undefined => {
  try { return new URL(path, siteUrl).href } catch { return undefined }
}

/* A JPEG is a rectangular photograph and gets 100px rounded corners; a
   PNG here is a shaped cut-out whose own transparency carries the outline. */
export const isPhoto = (src?: string | null) => !!src && /\.jpe?g$/i.test(src)

/* A section photo sits beside the words above 900px and above them below it. */
export const SECTION_IMAGE_SIZES = '(min-width: 900px) 460px, 100vw'

/** A short id from a section's heading, for names and ids that must differ
    between two sections of the same type on one page. */
export const blockKey = (heading: any, fallback: string) =>
  (heading?.children?.[0]?.children?.[0]?.text ?? fallback)
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)

/** BookingActions' props from Site Settings and the first location's phone. */
export const actionPropsFor = (settings?: any, phone?: string) => ({
  bookingUrl: settings?.bookingUrl,
  label: settings?.bookingCta?.buttonLabel,
  phone,
})

/** What the core section renderer passes every section. Site data comes from
    the page route and, in the editor, from the island (src/lib/islands.ts). */
export interface SectionProps {
  block: any
  tone: string
  index: number
  /** The page has no header or top banner (core/h1.ts). */
  plain?: boolean
  settings?: any
  phone?: string
  locations?: any[]
}

/** What the page renders every page and site part with. */
export interface PartProps {
  /** The page's own data (its fields, including the part's). */
  data: any
  settings?: any
  phone?: string
  locations?: any[]
  /** Every post, newest first, when the page shows a post list or the latest posts. */
  posts?: any[]
  /** Which page of the blog list this URL is (1 for the page itself). */
  listPage?: number
}

/** What the layout renders its site parts (header, footer) with. */
export interface LayoutPartProps {
  settings?: any
  locations?: any[]
  /** The current path, so a menu can mark where the visitor is. */
  pathname?: string
}

/** A path an item adds to the catch-all route (src/pages/[...slug].astro). */
export interface RoutePath {
  params: { slug: string | undefined }
  props: { kind: string; relativePath: string; listPage?: number }
}

/**
 * What an item adds to the site's URLs: its paths, its sitemap
 * entries, and, for a module with pages of its own, how to load one. Its page
 * component is in registry.pages.ts. Core's route renders the page inside the
 * layout and then the site parts that end every page (the booking panel).
 */
export interface ItemPaths {
  /** Static paths. `pages`: every page, for parts that add paths to pages
      (the blog list's /page/N/). */
  paths?: (ctx: { pages: any[] }) => Promise<RoutePath[]>
  /** Sitemap entries, as site paths. */
  sitemap?: () => Promise<{ path: string; priority: string }[]>
  /** A module's own kind of page: the `kind` its paths carry, ... */
  kind?: string
  /** ... and the page's title, description and props (its component is
      given those props plus relativePath, settings, phone). */
  load?: (relativePath: string, site: { settings: any; businessName: string }) =>
    Promise<{ title: string; description?: string; props: Record<string, any> }>
}

/** An edit marker, or no attribute at all. Data loaded without the editor's
    metadata (Site Settings on public pages) gives no marker, so public HTML
    stays exactly as it was; in an editor island it gives the field's marker. */
export const editMark = (object: any, property?: string, index?: number): string | undefined =>
  (object && tinaField(object, property as any, index)) || undefined
