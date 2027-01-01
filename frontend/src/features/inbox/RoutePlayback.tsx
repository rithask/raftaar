import { RouteProfile } from './RouteProfile'
import { Pause, Play, ArrowClockwise } from '@phosphor-icons/react'
import { LngLat, Marker, type Map } from 'maplibre-gl'
import { useEffect, useMemo, useState } from 'react'
import type { Position } from './TripMap'

const playbackDurationMilliseconds = 20_000

/** Fall back to distance when any timestamp is missing or out of order. */
function measureRoute(points: Position[], timestamps?: number[]) {
  const distances = [0]
  for (let index = 1; index < points.length; index++) {
    const segment = LngLat.convert(points[index - 1]).distanceTo(LngLat.convert(points[index]))
    distances.push(distances[index - 1] + segment)
  }
  const timed = timestamps?.length === points.length && timestamps.every((time, index) =>
    Number.isFinite(time) && (!index || time > timestamps[index - 1]))
  const offsets = timed ? timestamps.map(time => time - timestamps[0]) : distances
  const length = offsets[offsets.length - 1]

  function positionAt(progress: number): Position {
    const distance = progress * length
    let start = 0
    let end = points.length - 1
    while (end - start > 1) {
      const middle = Math.floor((start + end) / 2)
      if (offsets[middle] <= distance) start = middle
      else end = middle
    }
    const fraction = (distance - offsets[start]) / (offsets[end] - offsets[start] || 1)
    const [longitude, latitude] = points[start]
    const longitudeChange = (points[end][0] - longitude + 540) % 360 - 180
    return [longitude + fraction * longitudeChange, latitude + fraction * (points[end][1] - latitude)]
  }
  const speeds = timed ? distances.map((distance, index) => index === 0 ? 0 :
    (distance - distances[index - 1]) * 3600 / (offsets[index] - offsets[index - 1])) : undefined
  return { length, positionAt, timed, offsets, speeds }
}

export function RoutePlayback({ map, points, timestamps, expanded, elevations }: { expanded?: boolean; elevations?: number[]; map: Map; points: Position[]; timestamps?: number[] }) {
  const [speed, setSpeed] = useState(1)
  const [following, setFollowing] = useState(false)
  const route = useMemo(() => measureRoute(points, timestamps), [points, timestamps])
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
    const position = route.positionAt(progress)
    marker.setLngLat(position)
    if (following) map.setCenter(position)
  }, [route, marker, progress, following, map])

  useEffect(() => {
    if (!playing) return
    let previousTime = performance.now()
    let animationFrame: number
    function advance(time: number) {
      const elapsed = Math.max(0, time - previousTime)
      previousTime = time
      setProgress(previous => Math.min(1, previous + elapsed * speed / playbackDurationMilliseconds))
      animationFrame = requestAnimationFrame(advance)
    }
    const pause = () => setPlaying(false)
    animationFrame = requestAnimationFrame(advance)
    document.addEventListener('visibilitychange', pause)
    return () => {
      cancelAnimationFrame(animationFrame)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, speed])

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
    <>
      {expanded && (route.speeds || elevations?.every(Number.isFinite)) && (
        <div className="pointer-events-none absolute inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] space-y-2 rounded-2xl bg-white/90 px-4 py-2 text-stone-900 shadow-md backdrop-blur-md">
          {route.speeds && <RouteProfile label="Speed" unit="km/h" offsets={route.offsets} values={route.speeds} progress={progress} />}
          {elevations?.every(Number.isFinite) && <RouteProfile label="Elevation" unit="m" offsets={route.offsets} values={elevations} progress={progress} />}
        </div>
      )}
    <div className="absolute inset-x-3 bottom-[calc(1.75rem+env(safe-area-inset-bottom))] flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-stone-900 shadow-md">
      <button type="button" className="p-2" aria-label={playing ? 'Pause route' : 'Play route'} onClick={togglePlayback}>
        <Icon weight="fill" size={16} />
      </button>
      <button aria-label="Playback speed" className="p-1 text-xs font-semibold" onClick={() => setSpeed(speed === 2 ? 0.5 : speed * 2)}>{speed}×</button>
      <button aria-pressed={following} className="rounded-lg p-1 text-xs font-semibold aria-pressed:bg-blue-100 aria-pressed:text-blue-800"
        onClick={() => setFollowing(!following)}>Follow</button>
      <input type="range" aria-label={route.timed ? 'Route progress by time' : 'Route progress by distance'} className="min-w-0 flex-1 accent-blue-600"
        min={0} max={1} step={0.001} value={progress} aria-valuetext={`${Math.round(progress * 100)}%`}
        onChange={event => {
          setPlaying(false)
          setProgress(event.currentTarget.valueAsNumber)
        }} />
      <span className="num text-right text-xs">{route.timed && timestamps
        ? new Date(timestamps[0] + route.length * progress).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
        : Math.round(progress * 100) + '%'}</span>
    </div>
    </>
  )
}
