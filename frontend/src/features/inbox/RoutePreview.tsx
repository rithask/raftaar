import { useMemo } from 'react'
import { Spinner } from '@/ui'
import type { Position } from './TripMap'

/** A small local sketch while the interactive map loads. No tile requests or invented waypoints. */
function projectRoute(points: Position[]) {
  const stride = Math.max(1, Math.ceil(points.length / 250))
  const samples = points.filter((_, index) => index % stride === 0 || index === points.length - 1)
  const longitudeScale = Math.cos(samples[0][1] * Math.PI / 180)
  const horizontal = samples.map(([longitude]) => longitude * longitudeScale)
  const vertical = samples.map(([, latitude]) => -latitude)
  const left = Math.min(...horizontal)
  const top = Math.min(...vertical)
  const width = Math.max(...horizontal) - left
  const height = Math.max(...vertical) - top
  const scale = Math.max(width / 280, height / 140, 0.000001)
  return samples.map((_, index) => {
    const projectedLongitude = 160 + (horizontal[index] - left - width / 2) / scale
    const projectedLatitude = 90 + (vertical[index] - top - height / 2) / scale
    return `${projectedLongitude.toFixed(1)},${projectedLatitude.toFixed(1)}`
  }).join(' ')
}

export function RoutePreview({ points }: { points?: Position[] }) {
  const path = useMemo(() => points && points.length > 1 ? projectRoute(points) : null, [points])
  return (
    <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-accent-strong">
      {path && (
        <svg aria-hidden viewBox="0 0 320 180" className="absolute size-full opacity-50">
          <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span className={path ? 'absolute bottom-3 left-3' : undefined}><Spinner /></span>
      <span className="sr-only">Loading map…</span>
    </div>
  )
}
