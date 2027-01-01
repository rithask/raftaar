import { Pause, Play, ArrowClockwise } from '@phosphor-icons/react'
import { LngLat, Marker, type Map } from 'maplibre-gl'
import { useEffect, useMemo, useState } from 'react'
import type { Position } from './TripMap'

const playbackDurationMilliseconds = 20_000

/** Samples have no timestamps. Interpolate by distance so sparse segments don't jump. */
function measureRoute(points: Position[]) {
  const distances = [0]
  for (let index = 1; index < points.length; index++) {
    const segment = LngLat.convert(points[index - 1]).distanceTo(LngLat.convert(points[index]))
    distances.push(distances[index - 1] + segment)
  }
  const length = distances[distances.length - 1]

  function positionAt(progress: number): Position {
    const distance = progress * length
    let start = 0
    let end = points.length - 1
    while (end - start > 1) {
      const middle = Math.floor((start + end) / 2)
      if (distances[middle] <= distance) start = middle
      else end = middle
    }
    const fraction = (distance - distances[start]) / (distances[end] - distances[start] || 1)
    const [longitude, latitude] = points[start]
    const longitudeChange = (points[end][0] - longitude + 540) % 360 - 180
    return [longitude + fraction * longitudeChange, latitude + fraction * (points[end][1] - latitude)]
  }
  return { length, positionAt }
}

export function RoutePlayback({ map, points }: { map: Map; points: Position[] }) {
  const route = useMemo(() => measureRoute(points), [points])
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  const showMarker = playing || progress > 0
  const [marker] = useState(() => {
    const element = document.createElement('div')
    element.className = 'size-4 rounded-full border-[3px] border-white bg-blue-600 shadow-lg ring-4 ring-blue-500/30'
    element.setAttribute('aria-hidden', 'true')
    return new Marker({ element })
  })

  useEffect(() => {
    if (!showMarker) return
    marker.setLngLat(route.positionAt(0)).addTo(map)
    return () => { marker.remove() }
  }, [map, marker, route, showMarker])

  useEffect(() => {
    marker.setLngLat(route.positionAt(progress))
  }, [route, marker, progress])

  useEffect(() => {
    if (!playing) return
    let previousTime = performance.now()
    let animationFrame: number
    function advance(time: number) {
      const elapsed = Math.max(0, time - previousTime)
      previousTime = time
      setProgress(previous => Math.min(1, previous + elapsed / playbackDurationMilliseconds))
      animationFrame = requestAnimationFrame(advance)
    }
    const pause = () => setPlaying(false)
    animationFrame = requestAnimationFrame(advance)
    document.addEventListener('visibilitychange', pause)
    return () => {
      cancelAnimationFrame(animationFrame)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing])

  useEffect(() => {
    if (progress === 1) setPlaying(false)
  }, [progress])

  if (!route.length) return null
  const Icon = playing ? Pause : progress === 1 ? ArrowClockwise : Play
  function togglePlayback() {
    if (progress === 1) setProgress(0)
    setPlaying(!playing)
  }

  return (
    <div className="absolute inset-x-3 bottom-7 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-stone-900 shadow-md">
      <button type="button" className="p-2" aria-label={playing ? 'Pause route' : 'Play route'} onClick={togglePlayback}>
        <Icon weight="fill" size={16} />
      </button>
      <input type="range" aria-label="Route progress by distance" className="min-w-0 flex-1 accent-blue-600"
        min={0} max={1} step={0.001} value={progress} aria-valuetext={`${Math.round(progress * 100)}%`}
        onChange={event => {
          setPlaying(false)
          setProgress(event.currentTarget.valueAsNumber)
        }} />
      <span className="num w-10 text-right text-xs">{Math.round(progress * 100)}%</span>
    </div>
  )
}
