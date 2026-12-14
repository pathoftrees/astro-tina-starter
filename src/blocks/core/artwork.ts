/**
 * Decorative artwork by slot. The site names its artwork in
 * src/assets/shapes/index.ts; items and core pieces ask for a
 * slot here and draw nothing when the site has none. No item imports from
 * src/assets/shapes (the `block push` guard refuses it).
 */
import { artwork } from '../../assets/shapes'

export type ArtworkSlot =
  | 'bandTexture' | 'sectionShape' | 'cardBlobA' | 'cardBlobB'
  | 'iconContact' | 'iconHours' | 'iconLocation'
  | 'teamTopLayer' | 'profileTeamLayer' | 'heroShape'
  | 'softEdgeTop' | 'softEdgeBottom'

/** The slot's URL, or undefined when this site has no artwork for it. */
export const art = (slot: ArtworkSlot): string | undefined => {
  const a = (artwork as Record<string, any>)[slot]
  return typeof a === 'string' ? a : a?.src
}
