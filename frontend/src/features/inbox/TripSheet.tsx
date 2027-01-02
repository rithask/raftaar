import { RouteExport } from './RouteExport'
import { TripCategory } from './TripCategory'
import { RoutePreview } from './RoutePreview'
import type { Position } from './TripMap'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'
import { dateTime, n2 } from '@/lib/format'
import { BottomSheet } from '@/ui/BottomSheet'
import type { Trip } from '@/lib/types'
import { Spinner, cx } from '@/ui'
import { CornersOut, CornersIn, X, Path, DotsThreeOutline } from '@phosphor-icons/react'
import { readPointVisibility, savePointVisibility } from '@/lib/mapSettings'
import { ErrorBoundary } from '@/ui/ErrorBoundary'

export const loadTripMap = () => import('./TripMap')
const TripMap = lazy(loadTripMap)

function TripStop({ label, place, coordinates, timestamp }: {
  label: 'Start' | 'End'
  place: string | null
  coordinates: Position | null
  timestamp: string
}) {
  const location = coordinates && `${coordinates[1].toFixed(5)}, ${coordinates[0].toFixed(5)}`
  return (
    <div className="flex items-center gap-2.5">
      <span className={cx('size-2.5 shrink-0 rounded-full ring-4', label === 'Start' ? 'bg-emerald-500 ring-emerald-500/10' : 'bg-rose-500 ring-rose-500/10')} />
      <span className="sr-only">{label}</span>
      <span className="min-w-0 flex-1 break-words font-medium" title={location ?? undefined}>{place || location || label}</span>
      <span className="num text-xs text-stone-500">{dateTime(timestamp)}</span>
    </div>
  )
}

function position(longitude: number | null, latitude: number | null): Position | null {
  if (longitude === null || latitude === null || !(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) return null
  return [longitude, latitude]
}

async function loadPoints(tripId: number, signal: AbortSignal) {
  const samples = await api<{ lat: number; lng: number; timestamp?: string; altitude?: number }[]>(`/trips/${tripId}/points`, { signal })
  const points: Position[] = []
  const elevations: number[] = []
  const timestamps: number[] = []
  for (const sample of samples) {
    const coordinates = position(sample.lng, sample.lat)
    if (!coordinates) continue
    points.push(coordinates)
    elevations.push(sample.altitude ?? NaN)
    timestamps.push(Date.parse(sample.timestamp ?? ''))
  }
  return { points, timestamps, elevations }
}

export function tripPointsQuery(tripIdentifier: number) {
  return queryOptions({
    queryKey: ['tripPoints', tripIdentifier],
    queryFn: ({ signal }) => loadPoints(tripIdentifier, signal),
    retry: false,
    staleTime: 5 * 60_000,
    gcTime: 5 * 60_000,
  })
}

function useJourneyRoute(trip: Trip) {
  const points = useQuery(tripPointsQuery(trip.id))
  const previous = useQuery({ ...tripPointsQuery(trip.previousLegId ?? 0), enabled: !!trip.previousLegId })
  const route = useMemo(() => {
    if (!previous.data || !points.data) return points.data ?? previous.data
    return {
      points: [...previous.data.points, ...points.data.points],
      elevations: [...previous.data.elevations, ...points.data.elevations],
      timestamps: [...previous.data.timestamps, ...points.data.timestamps],
    }
  }, [previous.data, points.data])
  function retry() {
    if (points.isError) void points.refetch()
    if (previous.isError) void previous.refetch()
  }
  return {
    route,
    loading: points.isFetching || previous.isFetching,
    failed: points.isError || previous.isError,
    retry,
  }
}

interface TripSheetProperties {
  trip: Trip
  movement: string
  onClose: () => void
  children: ReactNode
}

export function TripSheet({ trip, movement, onClose, children }: TripSheetProperties) {
  const [expanded, setExpanded] = useState(false)
  const [showPoints, setShowPoints] = useState(readPointVisibility)
  function changeVisibility(visible: boolean) {
    setShowPoints(visible)
    try { savePointVisibility(visible) } catch { /* The control still works without storage. */ }
  }

  const { route, loading, failed, retry } = useJourneyRoute(trip)
  const track = route?.points
  const savedStart = useMemo(() => position(trip.startLon, trip.startLat), [trip.startLon, trip.startLat])
  const savedEnd = useMemo(() => position(trip.endLon, trip.endLat), [trip.endLon, trip.endLat])
  // A timeline can name the same place at both ends of a round trip.
  const firstSample = track?.[0]
  const lastSample = track?.at(-1)
  const repeatedLocation = savedStart && savedEnd && savedStart[0] === savedEnd[0] && savedStart[1] === savedEnd[1]
  const useTrackEndpoints = repeatedLocation && firstSample && lastSample &&
    (firstSample[0] !== lastSample[0] || firstSample[1] !== lastSample[1])
  const start = useTrackEndpoints ? firstSample : savedStart ?? firstSample ?? null
  const end = useTrackEndpoints ? lastSample : savedEnd ?? lastSample ?? null
  const minutes = Math.round((Date.parse(trip.endedAt) - Date.parse(trip.startedAt)) / 60000)
  const duration = minutes < 60 ? `${minutes} min` : [`${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ')
  const origin = trip.startPlace?.split(',')[0]
  const destination = trip.endPlace?.split(',')[0]
  const title = origin && destination && origin !== destination ? `${origin} → ${destination}` : 'Trip details'
  const hasCoordinates = start || end || track?.length
  return (
    <BottomSheet label={title} expanded={expanded} onClose={onClose}>
      <div className={expanded ? '' : "space-y-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-5"}>
        <header hidden={expanded} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="trip-heading" className="truncate text-lg font-semibold tracking-tight">{title}</h2>
            <p className="num mt-1 flex items-center gap-2 text-stone-500">
              <b className="font-semibold text-stone-900 dark:text-white">{n2(trip.distanceM / 1000)} km</b> · {duration} · {movement}
            </p>
          </div>
          <button aria-label="Close trip" className="rounded-full bg-stone-100 p-2.5 transition hover:bg-stone-200 active:scale-90 dark:bg-stone-800 dark:hover:bg-stone-700" onClick={onClose}><X size={18} /></button>
        </header>
        <div className={cx('relative isolate grid place-items-center overflow-hidden bg-stone-100 dark:bg-stone-800',
          expanded ? 'h-dvh' : 'h-[clamp(13rem,39dvh,24rem)] rounded-2xl')}>
          <ErrorBoundary fallback="section">
            <Suspense fallback={<RoutePreview points={track} />}>
              {hasCoordinates ? <TripMap start={start} end={end} points={track} expanded={expanded} elevations={route?.elevations} timestamps={route?.timestamps} showPoints={showPoints} /> :
                loading ? <Spinner /> : <p>No coordinates available</p>}
            </Suspense>
          </ErrorBoundary>
          {expanded && <div className="pointer-events-none absolute top-[max(0.75rem,env(safe-area-inset-top))] inset-x-16 mx-auto w-fit max-w-[55%] truncate rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-stone-900 shadow-sm backdrop-blur-md">{title}</div>}
          <button aria-label={expanded ? 'Exit full screen' : 'Full screen map'} onClick={() => setExpanded(!expanded)}
            className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 rounded-xl bg-white p-2.5 text-stone-900 shadow-md">
            {expanded ? <CornersIn size={18} /> : <CornersOut size={18} />}
          </button>
        </div>
        <div hidden={expanded} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div role="status" className="flex items-center gap-2 text-xs text-stone-500">
              {loading ? <><Spinner /> Loading route…</> : failed ?
                <>Route unavailable <button className="text-accent-strong underline" onClick={retry}>Retry</button></> :
                track?.length ? `${track.length.toLocaleString()} GPS points` : 'No GPS points'}
            </div>
            <div role="group" aria-label="Route display" className="flex rounded-xl bg-stone-100 p-1 dark:bg-stone-800">
              {[false, true].map(visible => (
                <button key={String(visible)} aria-pressed={showPoints === visible} onClick={() => changeVisibility(visible)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-stone-500 transition hover:text-accent active:scale-95 aria-pressed:bg-white aria-pressed:text-accent aria-pressed:shadow-sm dark:aria-pressed:bg-stone-700">
                  {visible ? <><DotsThreeOutline weight="fill" size={16} /> Points</> : <><Path size={16} /> Line</>}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3 px-1">
            <TripStop label="Start" place={trip.startPlace} coordinates={start} timestamp={trip.startedAt} />
            <TripStop label="End" place={trip.endPlace} coordinates={end} timestamp={trip.endedAt} />
          </div>
          {children}
          <TripCategory trip={trip} />
          {route && route.points.length > 1 && !failed && !loading && <RouteExport identifier={trip.id} route={route} />}
        </div>
      </div>
    </BottomSheet>
  )
}
