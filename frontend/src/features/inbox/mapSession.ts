import { addProtocol, Map, NavigationControl, type LngLatBounds, type StyleSpecification } from 'maplibre-gl'
import type { MapSettings } from '@/lib/mapSettings'

addProtocol('region', async (request, controller) => {
  const { readTile } = await import('@/lib/offlineMap')
  return { data: await readTile(request.url, controller.signal) }
})

const openStreetMapTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function mapStyle(settings: MapSettings): StyleSpecification | string {
  if (settings.mode === 'vector') return settings.url
  if (settings.mode === 'offline' && settings.vectorLayers?.length) {
    const layers: StyleSpecification['layers'] = [{ id: 'land', type: 'background', paint: { 'background-color': '#f4f2ed' } }]
    for (const [index, name] of settings.vectorLayers.entries()) {
      const source = { source: 'region', 'source-layer': name }
      const water = /water|ocean|river/i.test(name)
      layers.push({
        ...source, id: 'area-' + index, type: 'fill', filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-color': water ? '#b2dbec' : /park|forest|landcover/i.test(name) ? '#cbe5cf' : '#e7e3dd' },
      })
      layers.push({
        ...source, id: 'line-' + index, type: 'line', filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': water ? '#7fc5de' : '#a8a29e', 'line-width': 1.25 },
      })
    }
    return {
      version: 8, layers,
      sources: { region: { type: 'vector', tiles: [settings.url], minzoom: settings.minimumZoom, maxzoom: settings.maximumZoom } },
    }
  }
  return {
    version: 8,
    sources: {
      background: {
        type: 'raster', tileSize: 256, minzoom: settings.minimumZoom ?? 0, maxzoom: settings.maximumZoom ?? 19,
        tiles: [settings.mode === 'osm' ? openStreetMapTiles : settings.url],
      },
    },
    layers: [{ id: 'background', type: 'raster', source: 'background' }],
  }
}

export const fitOptions = { padding: 44, maxZoom: 16, duration: 0 }

interface MapSession {
  map: Map
  settings: MapSettings
  styleReady: boolean
  loaded: boolean
  failed: boolean
}

// Keep at most one detached canvas between reviews. Route layers and markers belong to TripMap.
let idleSession: MapSession | undefined
let disposalTimer: number | undefined

function disposeIdleMap() {
  window.clearTimeout(disposalTimer)
  idleSession?.map.remove()
  idleSession = undefined
}

export function acquireMap(host: HTMLElement, settings: MapSettings, bounds: LngLatBounds): MapSession {
  if (idleSession && !idleSession.failed && idleSession.settings.mode === settings.mode && idleSession.settings.url === settings.url) {
    const session = idleSession
    idleSession = undefined
    window.clearTimeout(disposalTimer)
    host.append(session.map.getContainer())
    session.map.resize()
    session.map.fitBounds(bounds, fitOptions)
    session.map.triggerRepaint()
    return session
  }

  disposeIdleMap()
  const container = document.createElement('div')
  container.className = 'size-full'
  host.append(container)
  const map = new Map({
    container,
    style: mapStyle(settings),
    bounds,
    fitBoundsOptions: fitOptions,
    attributionControl: { compact: false },
    renderWorldCopies: false,
  })
  const session: MapSession = { map, settings, styleReady: false, loaded: false, failed: false }
  map.once('style.load', () => { session.styleReady = true })
  map.once('load', () => { session.loaded = true })
  map.addControl(new NavigationControl({ showCompass: false }))
  return session
}

export function releaseMap(session: MapSession) {
  disposeIdleMap()
  session.map.stop()
  session.map.getContainer().remove()
  idleSession = session
  disposalTimer = window.setTimeout(disposeIdleMap, session.failed ? 0 : 45_000)
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) disposeIdleMap()
})
