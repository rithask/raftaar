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
  const categories = Array.from(new Set(trips.map(trip => trip.category).filter((name): name is string => !!name)))
  const filtered = tripTimeline(trips).filter(trip => !category || trip.category === category)
  return (
    <Section title="Trips" meta={`${totals.tripCount - removing.length} · ≈ ${km(totalKilometres)}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Timeline</h3>
        <select aria-label="Filter loaded trips" className="max-w-48 rounded-xl bg-stone-500/10 p-2 text-sm"
          value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <RouteHeatmap trips={trips.filter(trip => !category || trip.category === category)} />
      {!filtered.length && <p className="text-sm text-stone-500">No matches in loaded months.</p>}
      <HistoryList items={filtered} renderRow={trip => (
          <div key={trip.id} className="flex items-center gap-3 px-4 py-3">
            <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setPreview(trip)} aria-haspopup="dialog">
            <IconBadge tone="emerald"><Path size={18} /></IconBadge>
            <div className="min-w-0 flex-1">
              {/* where it went is the title when GeoPulse named its places; when it was, otherwise */}
              <div className="truncate font-medium">{tripPlaces(trip) ?? dateTime(trip.startedAt)}</div>
              <RowMeta>
                {trip.previousLegId && 'Merged · '}{trip.category && trip.category + ' · '}
                {[tripPlaces(trip) ? dateTime(trip.startedAt) : null, km(trip.distanceM / 1000), `${Math.round((new Date(trip.endedAt).getTime() - new Date(trip.startedAt).getTime()) / 60000)} min`]
                  .filter(Boolean).join(' · ')}
              </RowMeta>
            </div>
            </button>
            {!trip.previousLegId && <Button variant="ghost" className="shrink-0 !px-2.5 !py-1 text-xs" busy={unassign.isPending && unassign.variables.id === trip.id} onClick={() => unassign.mutate(trip)}>Remove</Button>}
          </div>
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
