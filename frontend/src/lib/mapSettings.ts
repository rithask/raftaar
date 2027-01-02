export type MapSettings = { mode: 'osm' | 'raster' | 'vector' | 'offline'; vectorLayers?: string[]; minimumZoom?: number; maximumZoom?: number; url: string; credit: string }
export const defaultMapSettings: MapSettings = { mode: 'osm', url: '', credit: '' }
export const mapStorageKey = 'raftaar.tripMap'

export function isValidMapSettings(settings: MapSettings) {
  const { mode, url, credit } = settings
  if (mode === 'osm') return true
  if (mode === 'offline') return typeof credit === 'string' && !!credit.trim() && /^region:\/\/[a-f0-9-]+\/\{z\}\/\{x\}\/\{y\}$/.test(url)
  if (typeof url !== 'string' || typeof credit !== 'string' || !URL.canParse(url)) return false
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false
  return mode === 'vector' || (mode === 'raster' && !!credit.trim() && ['{z}', '{x}', '{y}'].every(token => url.includes(token)))
}

export function readMapSettings(): MapSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(mapStorageKey) || 'null')
    if (saved && isValidMapSettings(saved)) return saved
  } catch { /* Storage may be blocked. */ }
  return defaultMapSettings
}

const pointVisibilityKey = 'raftaar.showTripPoints'

export function readPointVisibility() {
  try {
    return localStorage.getItem(pointVisibilityKey) === 'true'
  } catch {
    return false
  }
}

export function savePointVisibility(visible: boolean) {
  localStorage.setItem(pointVisibilityKey, String(visible))
}
