import { RouteComparisons } from '../RouteComparisons'
import { RouteHeatmap } from '../RouteHeatmap'
import { tripTimeline, type Journey } from '../tripTimeline'
import { JourneyActions } from '../JourneyActions'
import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { TripSheet } from '@/features/inbox/TripSheet'
import { LoadFailure } from '@/ui/feedback'
import { HistoryList } from '@/ui/HistoryList'
import { usePendingChanges } from '@/lib/pendingChanges'
import { Path } from '@phosphor-icons/react'
import { useTripHistory } from '../useTripHistory'
import { dateTime, km } from '@/lib/format'
import { tripPlaces } from '@/lib/trips'
import { type Trip } from '@/lib/types'
import { useSave } from '@/lib/useSave'
import { Button, EmptyState, ErrorText, IconBadge, ListSkeleton, RowMeta, Section } from '@/ui'
import { refresh } from '@/lib/queries'
import { inboxRequests } from '@/features/inbox/inboxRequests'

export function TripsTab({ vehicleId }: { vehicleId: number }) {
  const [preview, setPreview] = useState<Journey | null>(null)
  const [category, setCategory] = useState('')
  const pendingChanges = usePendingChanges()
  const history = useTripHistory(vehicleId)
  const unassign = useSave((trip: Trip) => inboxRequests.unassignTrips([trip.id]), {
    pendingChanges: trip => [`restore:trip:${trip.id}`],
    refresh: refresh.inbox, done: 'Moved back to Inbox', undo: (_, trip) => inboxRequests.assignTrips([trip.id], trip.vehicleId),
  })
  if (history.isPending) return <ListSkeleton />
  if (!history.data) return <LoadFailure resource="trip history" query={history} />
  const loaded = history.data.pages.flatMap(month => month.items)
  const trips = loaded.filter(trip => !pendingChanges.has(`restore:trip:${trip.id}`))
  const totals = history.data.pages[0].totals
  if (!trips.length || !totals) return <EmptyState icon={<Path size={40} />} title="No trips">Trips you assign to this vehicle in the Inbox show up here.</EmptyState>
  const removing = loaded.filter(trip => pendingChanges.has(`restore:trip:${trip.id}`))
  const removedMeters = removing.reduce((distance, trip) => distance + trip.distanceM, 0)
  const totalKilometres = ((totals.distanceMeters ?? 0) - removedMeters) / 1000
  const timeline = tripTimeline(trips)
  const categories = Array.from(new Set(timeline.map(trip => trip.category).filter((name): name is string => !!name)))
  const selected = categories.includes(category) ? category : ''
  const filtered = timeline.filter(trip => !selected || trip.category === selected)
  return (
    <Section title="Trips" meta={`${totals.tripCount - removing.length} · ≈ ${km(totalKilometres)}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Timeline</h3>
        <select aria-label="Filter loaded trips" className="max-w-48 rounded-xl bg-stone-500/10 p-2 text-sm"
          value={selected} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <RouteComparisons trips={filtered} />
      <RouteHeatmap trips={filtered.flatMap(journey => journey.earlier ? [journey, journey.earlier] : [journey])} />
      {!filtered.length && <p className="text-sm text-stone-500">No matches in loaded months.</p>}
      <HistoryList items={filtered} renderRow={journey => (
        <TimelineRow key={journey.id} journey={journey} open={() => setPreview(journey)}
          removing={unassign.isPending && unassign.variables.id === journey.id}
          remove={() => unassign.mutate(journey)} />
      )} />
      <AnimatePresence>
        {preview && <TripSheet key={preview.id} trip={preview} movement={preview.movementType ?? 'Trip'}
          onClose={() => setPreview(null)}>
          <JourneyActions journey={preview} close={() => setPreview(null)} />
        </TripSheet>}
      </AnimatePresence>
      <ErrorText error={unassign.error ?? history.error} />
      {history.hasNextPage && (
        <Button busy={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>Show earlier month</Button>
      )}
    </Section>
  )
}

interface TimelineRowProperties {
  journey: Journey
  open: () => void
  remove: () => void
  removing: boolean
}

function TimelineRow({ journey, open, remove, removing }: TimelineRowProperties) {
  const places = tripPlaces(journey)
  const duration = Math.round((Date.parse(journey.endedAt) - Date.parse(journey.startedAt)) / 60_000)
  const details = [
    journey.previousLegId && 'Merged',
    journey.category,
    places && dateTime(journey.startedAt),
    km(journey.distanceM / 1000),
    `${duration} min`,
  ].filter(Boolean).join(' · ')

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={open} aria-haspopup="dialog">
        <IconBadge tone="emerald"><Path size={18} /></IconBadge>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{places ?? dateTime(journey.startedAt)}</div>
          <RowMeta>{details}</RowMeta>
          {journey.mergeCandidate && (
            <span className="text-xs font-medium text-accent-strong">
              Review merge · {Math.round((Date.parse(journey.startedAt) - Date.parse(journey.mergeCandidate.endedAt)) / 60_000)} min between trips
            </span>
          )}
        </div>
      </button>
      {!journey.previousLegId && (
        <Button variant="ghost" className="shrink-0 !px-2.5 !py-1 text-xs" busy={removing} onClick={remove}>
          Remove
        </Button>
      )}
    </div>
  )
}
