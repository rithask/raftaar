import { Spinner, cx } from '@/ui'
import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Map, Marker, NavigationControl, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { readMapSettings, type MapSettings } from '@/lib/mapSettings'

export type Position = [longitude: number, latitude: number]
interface TripMapProperties {
  start: Position | null
  end: Position | null
  points?: Position[]
  showPoints: boolean
}

const openStreetMapTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function mapStyle(settings: MapSettings): StyleSpecification | string {
  if (settings.mode === 'vector') return settings.url
  return {
    version: 8,
    sources: {
      background: {
        type: 'raster', tileSize: 256, maxzoom: 19,
        tiles: [settings.mode === 'osm' ? openStreetMapTiles : settings.url],
      },
    },
    layers: [{ id: 'background', type: 'raster', source: 'background' }],
  }
}

function drawTrack(map: Map, points: Position[]) {
  if (!points.length) return
  if (points.length > 1) {
    map.addSource('raftaar-track', {
      type: 'geojson',
      data: { type: 'LineString', coordinates: points },
    })
    map.addLayer({
      id: 'raftaar-outline', type: 'line', source: 'raftaar-track',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fff', 'line-width': 7, 'line-opacity': 0.85 },
    })
    map.addLayer({
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      id: 'raftaar-track', type: 'line', source: 'raftaar-track',
      paint: { 'line-color': '#2563eb', 'line-width': 4 },
    })
  }
  map.addSource('raftaar-points', {
    type: 'geojson',
    data: { type: 'MultiPoint', coordinates: points },
  })
  map.addLayer({
    layout: { visibility: 'none' },
    id: 'raftaar-points', type: 'circle', source: 'raftaar-points',
    paint: { 'circle-radius': 3, 'circle-color': '#1e40af', 'circle-stroke-color': 'white', 'circle-stroke-width': 1 },
  })
}

function routeBounds({ start, end, points }: Omit<TripMapProperties, 'showPoints'>) {
  const bounds = new LngLatBounds()
  for (const point of [start, ...(points ?? []), end]) if (point) bounds.extend(point)
  return bounds
}

const fitOptions = { padding: 44, maxZoom: 16, duration: 0 }

export default function TripMap(properties: TripMapProperties) {
  const { start, end, points, showPoints } = properties
  const container = useRef<HTMLDivElement>(null)
  const [initialBounds] = useState(() => routeBounds(properties))
  const [settings] = useState(readMapSettings)
  const activeMap = useRef<Map | null>(null)
  const [map, setMap] = useState<Map>()
  const [styleReady, setStyleReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState('')

  // Start fetching the basemap while GeoPulse is still returning samples.
  useEffect(() => {
    let instance: Map
    try {
      instance = new Map({
        container: container.current!,
        style: mapStyle(settings),
        bounds: initialBounds,
        fitBoundsOptions: fitOptions,
        attributionControl: { compact: false },
        renderWorldCopies: false,
      })
    } catch {
      setLoading(false)
      setFailure('Map unavailable. Check WebGL support and map settings.')
      return
    }
    instance.on('error', () => {
      setLoading(false)
      setFailure('Some map data failed to load. Check your connection or Settings → Maps.')
    })
    instance.once('style.load', () => setStyleReady(true))
    instance.once('load', () => setLoading(false))
    instance.addControl(new NavigationControl({ showCompass: false }))
    activeMap.current = instance
    setMap(instance)
    return () => {
      activeMap.current = null
      instance.remove()
    }
  }, [settings, initialBounds])

  useEffect(() => {
    if (!map) return
    const startMarker = start && new Marker({ color: '#059669', scale: 0.8 }).setLngLat(start).addTo(map)
    const endMarker = end && new Marker({ color: '#e11d48', scale: 0.8 }).setLngLat(end).addTo(map)
    if (points?.length) map.fitBounds(routeBounds({ start, end, points }), fitOptions)
    return () => {
      startMarker?.remove()
      endMarker?.remove()
    }
  }, [map, start, end, points])

  useEffect(() => {
    if (!map || !styleReady || !points?.length) return
    drawTrack(map, points)
    return () => {
      if (map !== activeMap.current) return
      for (const layer of ['raftaar-points', 'raftaar-track', 'raftaar-outline']) {
        if (map.getLayer(layer)) map.removeLayer(layer)
      }
      for (const source of ['raftaar-points', 'raftaar-track']) {
        if (map.getSource(source)) map.removeSource(source)
      }
    }
  }, [map, styleReady, points])

  useEffect(() => {
    if (map && styleReady && points?.length) {
      map.setLayoutProperty('raftaar-points', 'visibility', showPoints ? 'visible' : 'none')
    }
  }, [map, styleReady, points, showPoints])

  return (
    <>
      <div ref={container} className={cx('!absolute inset-0 text-stone-900 transition-opacity duration-200', loading && 'opacity-0')} />
      {loading && <span role="status" className="grid place-items-center text-accent-strong">
        <Spinner /><span className="sr-only">Loading map…</span>
      </span>}
      {!loading && settings.mode !== 'vector' && (
        <div className="absolute bottom-0 right-0 max-w-full bg-white/90 px-2 text-[10px] text-stone-700">
          {settings.mode === 'raster' && <span>{settings.credit} · </span>}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
        </div>
      )}
      {failure && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-white p-2 text-xs text-red-700">{failure}</p>}
    </>
  )
}
