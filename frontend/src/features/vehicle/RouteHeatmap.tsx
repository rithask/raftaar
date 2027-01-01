import { useQueries } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { loadTripMap, tripPointsQuery } from '@/features/inbox/TripSheet'
import type { Position } from '@/features/inbox/TripMap'
import type { Trip } from '@/lib/types'
import { Button, Card, Loading } from '@/ui'

const TripMap = lazy(loadTripMap)

/** One vote per trip per roughly 50 metre cell, so waiting at a light doesn't inflate the heat. */
function distinctCells(points: Position[]) {
  const cells = new Map<string, Position>()
  for (const point of points) {
    cells.set(point.map(value => Math.round(value * 2000)).join(','), point)
  }
  return Array.from(cells.values())
}

function Heatmap({ trips }: { trips: Trip[] }) {
  const tracks = useQueries({ queries: trips.map(trip => tripPointsQuery(trip.id)) })
  if (tracks.some(track => track.isPending)) return <Loading />
  const routes = tracks.flatMap(track => track.data?.points.length ? [track.data.points] : [])
  const points = routes.flatMap(distinctCells)
  return (
    <Card padded className="space-y-2">
      {points.length > 0 && (
        <div data-own-swipe className="relative isolate h-72 overflow-hidden rounded-xl">
          <Suspense fallback={<Loading />}>
            <TripMap start={null} end={null} points={points} showPoints={false} heatmap />
          </Suspense>
        </div>
      )}
      <p className="text-xs text-stone-500">{routes.length} of {trips.length} recent trips have GPS tracks.
        {points.length > 0 && ' Warmer areas show more overlapping tracks.'}</p>
      {tracks.some(track => track.isError) && (
        <Button onClick={() => tracks.filter(track => track.isError).forEach(track => void track.refetch())}>Retry missing routes</Button>
      )}
    </Card>
  )
}

export function RouteHeatmap({ trips }: { trips: Trip[] }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="space-y-2">
      <button aria-expanded={visible} className="text-sm font-semibold text-accent-strong" onClick={() => setVisible(!visible)}>
        {visible ? 'Hide route heatmap' : 'Show route heatmap'}
      </button>
      {visible && <Heatmap trips={trips.slice(0, 8)} />}
    </div>
  )
}
