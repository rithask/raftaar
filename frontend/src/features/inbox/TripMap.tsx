import { useRouteAnalysis } from './useRouteAnalysis'
import { RoutePlayback } from './RoutePlayback'
import { RoutePreview } from './RoutePreview'
import { cx } from '@/ui'
import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, type Map, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { acquireMap, releaseMap, fitOptions } from './mapSession'
import { readMapSettings } from '@/lib/mapSettings'

export type Position = [longitude: number, latitude: number]
interface TripMapProperties {
  start: Position | null
  end: Position | null
  points?: Position[]
  expanded?: boolean
  elevations?: number[]
  timestamps?: number[]
  heatmap?: boolean
  showPoints: boolean
}

function drawTrack(map: Map, points: Position[], heatmap = false) {
  if (!points.length) return
  if (!heatmap && points.length > 1) {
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
  if (heatmap) {
    map.addLayer({
      id: 'raftaar-points', type: 'heatmap', source: 'raftaar-points',
      paint: { 'heatmap-radius': 16, 'heatmap-opacity': 0.75, 'heatmap-intensity': 0.6 },
    })
    return
  }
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

export default function TripMap(properties: TripMapProperties) {
  const { start, end, points, showPoints, heatmap } = properties
  const container = useRef<HTMLDivElement>(null)
  const [initialBounds] = useState(() => routeBounds(properties))
  const [settings] = useState(readMapSettings)
  const [map, setMap] = useState<Map>()
  const [styleReady, setStyleReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [terrain, setTerrain] = useState(false)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (!map) return
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [map])

  // Start fetching the basemap while GeoPulse is still returning samples.
  useEffect(() => {
    let session: ReturnType<typeof acquireMap>
    try {
      session = acquireMap(container.current!, settings, initialBounds)
    } catch {
      setLoading(false)
      setFailure('Map unavailable. Check WebGL support and map settings.')
      return
    }
    const instance = session.map
    const handleFailure = () => {
      session.failed = true
      setLoading(false)
      setFailure('Some map data failed to load. Check your connection or Settings → Maps.')
    }
    const revealMap = () => setLoading(false)
    const prepareTrack = () => setStyleReady(true)
    instance.on('error', handleFailure)
    if (session.styleReady) prepareTrack()
    else instance.once('style.load', prepareTrack)
    const readyEvent = session.loaded ? 'render' : 'load'
    instance.once(readyEvent, revealMap)
    setMap(instance)
    return () => {
      instance.off('error', handleFailure)
      instance.off('style.load', prepareTrack)
      instance.off(readyEvent, revealMap)
      releaseMap(session)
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
    drawTrack(map, points, heatmap)
    return () => {
      for (const layer of ['raftaar-points', 'raftaar-track', 'raftaar-outline']) {
        if (map.getLayer(layer)) map.removeLayer(layer)
      }
      for (const source of ['raftaar-points', 'raftaar-track']) {
        if (map.getSource(source)) map.removeSource(source)
      }
    }
  }, [map, styleReady, points, heatmap])

  useEffect(() => {
    if (!heatmap && map && styleReady && points?.length) {
      map.setLayoutProperty('raftaar-points', 'visibility', showPoints ? 'visible' : 'none')
    }
  }, [map, styleReady, points, showPoints, heatmap])

  const elevationSource = map && styleReady && settings.mode === 'vector'
    ? Object.entries(map.getStyle().sources).find(([, source]) => source.type === 'raster-dem')?.[0] : undefined

  useEffect(() => {
    if (!map || !elevationSource || !terrain || !properties.expanded) return
    const original = map.getTerrain()
    const pitch = map.getPitch()
    map.setTerrain({ source: elevationSource, exaggeration: 1.2 })
    map.easeTo({ pitch: 55, duration: 400 })
    return () => {
      map.setTerrain(original ?? null)
      map.jumpTo({ pitch })
    }
  }, [map, terrain, elevationSource, properties.expanded])

  const analysis = useRouteAnalysis(map, points, properties.timestamps, styleReady && !heatmap)
  return (
    <>
      <div ref={container} className={cx('!absolute inset-0 text-stone-900 transition-opacity duration-200', loading && 'opacity-0')} />
      {properties.expanded && elevationSource && (
        <button className="absolute left-3 top-[calc(7rem+env(safe-area-inset-top))] rounded-xl bg-white px-3 py-2 text-xs font-medium text-stone-900 shadow-md"
          aria-pressed={terrain} onClick={() => setTerrain(!terrain)}>{terrain ? 'Flat map' : '3D terrain'}</button>
      )}
      {properties.expanded && analysis.available && (
        <button className="absolute left-3 top-[calc(4rem+env(safe-area-inset-top))] rounded-xl bg-white/95 px-3 py-2 text-xs font-medium text-stone-900 shadow-md"
          aria-pressed={analysis.showSpeed} onClick={() => analysis.setShowSpeed(!analysis.showSpeed)}>
          {analysis.showSpeed ? <><span className="text-teal-700">Under 30</span> · <span className="text-blue-700">30–69</span> · <span className="text-orange-700">70+ km/h</span></> : 'Speed colours'}
        </button>
      )}
      {loading && !heatmap && <RoutePreview points={points} />}
      {!heatmap && !loading && map && points && points.length > 1 && <RoutePlayback map={map} points={points} timestamps={properties.timestamps} expanded={properties.expanded} elevations={properties.elevations} />}
      {!loading && settings.mode !== 'vector' && (
        <div className="absolute bottom-0 right-0 max-w-full bg-white/90 px-2 text-[10px] text-stone-700">
          {settings.mode !== 'osm' && <span>{settings.credit} · </span>}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
        </div>
      )}
      {failure && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-white p-2 text-xs text-red-700">{failure}</p>}
    </>
  )
}
