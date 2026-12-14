/**
 * Builds a static map image for a location, from OpenStreetMap tiles.
 *
 * WHY NOT AN EMBED: a Google Maps iframe in a site-wide footer loads on every
 * page of the site. That is a third-party frame, its scripts and its cookies,
 * loaded for every visitor — on a page where the map is decoration next to an
 * address. A flat image that links out to Google Maps looks the same, costs one
 * small request we serve ourselves, and keeps the visitor's data out of it.
 *
 * WHY OSM: the tiles are open data. Google's Maps tiles are licensed for
 * display through their APIs, not for downloading and re-hosting, so
 * screenshotting their embed and shipping it would not be ours to ship.
 * OpenStreetMap is ODbL: free to use with attribution, which SiteFooter renders
 * beside the maps. Google still gets the click, because the image links to the
 * business's own Google listing — which is what the business actually wants.
 *
 * Usage:
 *   node scripts/make-static-map.mjs "1 Example Street, Suburbia NSW 2000" main-office
 *
 * Writes src/assets/uploads/map-<slug>.png. Run rarely; both services below
 * ask for low volume and a real User-Agent, which this sends.
 */
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'

// Both services ask for a User-Agent that names the app and a contact.
const UA = `static-map-builder/1.0 (${process.env.MAP_CONTACT_EMAIL ?? 'set MAP_CONTACT_EMAIL'})`
const ZOOM = 17
const COLS = 2
const ROWS = 2
const TILE = 256

const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z
const latToY = (lat, z) => {
  const r = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z
}

async function geocode(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
  const res = await fetch(url, { headers: { 'user-agent': UA } })
  if (!res.ok) throw new Error(`Geocode failed: ${res.status}`)
  const [hit] = await res.json()
  if (!hit) throw new Error(`No match for "${query}"`)
  return { lat: Number(hit.lat), lon: Number(hit.lon), display: hit.display_name }
}

async function staticMap({ lat, lon }) {
  const cx = lonToX(lon, ZOOM)
  const cy = latToY(lat, ZOOM)
  const x0 = Math.floor(cx) - Math.floor(COLS / 2)
  const y0 = Math.floor(cy) - Math.floor(ROWS / 2)

  const tiles = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const res = await fetch(`https://tile.openstreetmap.org/${ZOOM}/${x0 + c}/${y0 + r}.png`, {
        headers: { 'user-agent': UA },
      })
      if (!res.ok) throw new Error(`Tile ${x0 + c},${y0 + r} failed: ${res.status}`)
      tiles.push({ input: Buffer.from(await res.arrayBuffer()), left: c * TILE, top: r * TILE })
    }
  }

  // Where the address actually falls inside the stitched image.
  const pinX = Math.round((cx - x0) * TILE)
  const pinY = Math.round((cy - y0) * TILE)
  const pin = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 24 32">
       <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="#334642"/>
       <circle cx="12" cy="12" r="4.5" fill="#d4af7e"/>
     </svg>`
  )

  return sharp({ create: { width: COLS * TILE, height: ROWS * TILE, channels: 4, background: '#e8e8e8' } })
    .composite([...tiles, { input: pin, left: pinX - 17, top: pinY - 44 }])
    .png({ compressionLevel: 9 })
    .toBuffer()
}

const [address, slug] = process.argv.slice(2)
if (!address || !slug) {
  console.error('usage: node scripts/make-static-map.mjs "<address>" <slug>')
  process.exit(1)
}
const place = await geocode(address)
console.log(`${slug}: ${place.lat}, ${place.lon}  — ${place.display}`)
const out = `src/assets/uploads/map-${slug}.png`
await writeFile(out, await staticMap(place))
console.log(`wrote ${out}`)
