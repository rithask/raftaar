import { Marker, Popup, type Map, type GeoJSONSource } from 'maplibre-gl'
import { useEffect, useState } from 'react'
import type { Position } from './TripMap'

export function useRouteAnalysis(map: Map | undefined, points: Position[] | undefined, timestamps: number[] | undefined, enabled: boolean) {
  const [showSpeed, setShowSpeed] = useState(false)
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    if (!enabled || !map || !points || points.length < 2) return
    const worker = new Worker(new URL('./routeAnalysis.worker.ts', import.meta.url), { type: 'module' })
    const markers: Marker[] = []
    const clearStops = () => markers.splice(0).forEach(marker => marker.remove())
    let zoom = Math.floor(map.getZoom())
    const analyse = () => {
      const nextZoom = Math.floor(map.getZoom())
      if (nextZoom === zoom) return
      zoom = nextZoom
      worker.postMessage(zoom)
    }
    worker.onmessage = ({ data }) => {
      clearStops()
      map.getSource<GeoJSONSource>('raftaar-track')?.setData({
        type: 'LineString', coordinates: data.coordinates,
      })
      const collection = { type: 'FeatureCollection' as const, features: data.features }
      const source = map.getSource<GeoJSONSource>('route-speed')
      if (source) source.setData(collection)
      else {
        map.addSource('route-speed', { type: 'geojson', data: collection })
        map.addLayer({
          id: 'route-speed', type: 'line', source: 'route-speed',
          layout: { visibility: 'none', 'line-cap': 'round' },
          paint: { 'line-width': 4, 'line-color': ['step', ['get', 'speed'], '#0d9488', 30, '#2563eb', 70, '#c2410c'] },
        }, 'raftaar-points')
      }
      setAvailable(data.features.length > 0)
      for (const stop of data.stops.slice(0, 40)) {
        const element = document.createElement('button')
        element.className = 'rounded-full bg-white px-2 py-1 text-xs font-semibold text-stone-900 shadow-md'
        element.textContent = stop.minutes + ' min'
        const location = stop.position.map((coordinate: number) => coordinate.toFixed(5)).reverse().join(', ')
        const popup = new Popup({ offset: 16 }).setText(`Estimated stop · ${stop.minutes} min · ${location}`)
        markers.push(new Marker({ element }).setLngLat(stop.position).setPopup(popup).addTo(map))
      }
    }
    worker.postMessage({ points, timestamps: timestamps ?? [], zoom })
    map.on('zoomend', analyse)
    return () => {
      worker.terminate()
      map.off('zoomend', analyse)
      clearStops()
      if (map.getLayer('route-speed')) map.removeLayer('route-speed')
      if (map.getSource('route-speed')) map.removeSource('route-speed')
      setAvailable(false)
    }
  }, [map, points, timestamps, enabled])

  useEffect(() => {
    if (available && map?.getLayer('route-speed')) map.setLayoutProperty('route-speed', 'visibility', showSpeed ? 'visible' : 'none')
  }, [map, available, showSpeed])
  return { available, showSpeed, setShowSpeed }
}
