import { api } from '@/lib/api'
import { useTripQueue, useQueuedTrips } from '@/app/TripQueueProvider'
import type { TripAssignment } from '@/lib/tripQueue'
import { unreachable } from '@/lib/outbox'
import { useTripPrefetch } from './useTripPrefetch'
import { usePendingChanges } from '@/lib/pendingChanges'
import { CaretRight, Check, MapTrifold } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { refresh } from '@/lib/queries'
import { type Trip, type Vehicle } from '@/lib/types'
import { useSave } from '@/lib/useSave'
import { vehicleNames } from '@/lib/vehicles'
import { KindIcon } from '@/features/vehicle/VehicleArt'
import { Button, Card, Chip, SwipeRow, popSpring, Section, softSpring } from '@/ui'
import { TripSheet } from './TripSheet'
import { byDay } from './byDay'
import { cardMotion } from './cardMotion'
import { inboxRequests } from './inboxRequests'
import { tripPlaces, tripTitle, tripWhen } from '@/lib/trips'

const MODE: Record<string, string> = { CAR: 'Car', MOTORCYCLE: 'Motorcycle', UNKNOWN: 'Unknown mode' }

function movementLabel(trip: Trip) {
  return MODE[trip.movementType ?? 'UNKNOWN'] ?? 'Unknown mode'
}

/** Trips by day. Tap a vehicle on a trip, or pick several and put them all on one vehicle. */
export function TripsToSort({ trips: importedTrips, vehicles }: { trips: Trip[]; vehicles: Vehicle[] }) {
  const queue = useTripQueue()
  const queuedTrips = useQueuedTrips()
  const pendingChanges = usePendingChanges()
  const trips = useMemo(() => importedTrips.filter(trip => !queuedTrips.has(trip.id) && !pendingChanges.has(`trip:${trip.id}`)), [importedTrips, pendingChanges, queuedTrips])
  const [preview, setPreview] = useState<Trip | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [category, setCategory] = useState('')
  const categorize = useSave(() => api('/trips/categories', {
    method: 'PUT', body: { tripIds: picked, name: category.trim() },
  }), {
    refresh: refresh.inbox, done: 'Trip categories updated',
    onDone: () => { setPicked([]); setCategory('') },
  })
  const vehicleName = vehicleNames(vehicles)
  const assign = useSave(
    async (assignment: TripAssignment) => {
      try {
        await inboxRequests.assignTrips(assignment.tripIds, assignment.vehicleId)
        return { ...assignment, queued: false }
      } catch (error) {
        if (!unreachable(error)) throw error
        queue.enqueue(assignment)
        return { ...assignment, queued: true }
      }
    },
    {
      refresh: refresh.inbox,
      pendingChanges: assignment => assignment.tripIds.map(tripId => `trip:${tripId}`),
      done: ({ tripIds, vehicleId, queued }) => queued ? 'Trip changes queued' : `${tripIds.length === 1 ? 'Trip' : `${tripIds.length} trips`} ${vehicleId ? `added to ${vehicleName(vehicleId)}` : 'marked not mine'}`,
      canUndo: result => !result.queued,
      undo: ({ tripIds }) => inboxRequests.unassignTrips(tripIds),
    },
  )
  const days = useMemo(() => byDay(trips, (trip) => trip.startedAt), [trips])
  const toggle = (id: number) => setPicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))

  const prefetch = useTripPrefetch()

  function assignTrips(tripIds: number[], vehicleId: number | null) {
    setPicked([])
    setPreview(null)
    assign.mutate({ tripIds, vehicleId })
  }

  function rightSwipeFor(trip: Trip) {
    const vehicle = vehicles.find(candidate => candidate.id === trip.suggestedVehicleId)
      ?? (vehicles.length === 1 ? vehicles[0] : undefined)
    if (!vehicle) return { label: 'Choose vehicle', perform: () => setPreview(trip) }
    return { label: vehicle.name, perform: () => assignTrips([trip.id], vehicle.id) }
  }

  function assignmentOptions(trip: Trip) {
    const assignTrip = (vehicleId: number | null) => assignTrips([trip.id], vehicleId)
    return (
      <>
        {vehicles.map((vehicle) => (
          <Chip key={vehicle.id} onClick={() => assignTrip(vehicle.id)} className={trip.suggestedVehicleId === vehicle.id ? '!bg-accent-soft !ring-accent-strong/40' : ''}>
            <KindIcon kind={vehicle.kind} size={14} /> {vehicle.name}
            {trip.suggestedVehicleId === vehicle.id && !!trip.routeMatches && <span className="text-xs">· {trip.routeMatches} similar trips</span>}
          </Chip>
        ))}
        <Chip onClick={() => assignTrip(null)} className="text-stone-500">Not mine</Chip>
      </>
    )
  }

  if (!trips.length && queuedTrips.size) return null
  return (
    <Section title="Trips to sort" meta={String(trips.length)} className="!space-y-3"
      action={picked.length === 0 && trips.length > 1 && <Button variant="ghost" className="!py-1 text-xs" onClick={() => setPicked(trips.map((trip) => trip.id))}>Select all</Button>}>
      <AnimatePresence>
      {picked.length > 0 && (
        <motion.div key="bar" className="sticky top-2 z-20 sm:top-16" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={softSpring}>
        <Card padded raised className="space-y-2 shadow-lg">
          <div className="text-sm">Assign <b className="num">{picked.length}</b> trip{picked.length === 1 ? '' : 's'} to</div>
          <div className="flex flex-wrap gap-2">
            {vehicles.map((vehicle) => (
              <Button key={vehicle.id} variant="primary" className="!py-1.5" onClick={() => assignTrips(picked, vehicle.id)}>
                <KindIcon kind={vehicle.kind} size={16} /> {vehicle.name}
              </Button>
            ))}
            <Button variant="secondary" className="!py-1.5" onClick={() => assignTrips(picked, null)}>Not mine</Button>
            <Button variant="ghost" className="!py-1.5" onClick={() => setPicked([])}>Cancel</Button>
          </div>
          <div className="flex items-center gap-2 border-t border-divider pt-2">
            <input className="min-w-0 flex-1 rounded-xl bg-stone-500/10 p-2 text-base" aria-label="Bulk category"
              maxLength={48} placeholder="Category for selection" value={category} onChange={event => setCategory(event.target.value)} />
            <Button disabled={!category.trim() || picked.length > 500} busy={categorize.isPending} onClick={() => categorize.mutate(undefined)}>Apply</Button>
          </div>
          {picked.length > 500 && <p className="text-xs text-caption">Select up to 500 trips to categorize.</p>}
        </Card>
        </motion.div>
      )}
      </AnimatePresence>
      {!picked.length && trips.length > 0 && (
        <p className="text-xs text-stone-500">Swipe right to assign or choose a vehicle. Swipe left for “Not mine”.</p>
      )}
      {days.map(([day, list]) => (
        <div key={day} className="space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>{day}</span>
            <button className="rounded px-1 underline transition active:opacity-60" onClick={() => setPicked((ids) => [...new Set([...ids, ...list.map((trip) => trip.id)])])}>Select day</button>
          </div>
          <AnimatePresence initial={false} mode="popLayout">
          {list.map((trip) => (
            <motion.div key={trip.id} {...cardMotion}>
            <SwipeRow enabled={!picked.length} action="Not mine" onSwipe={() => assignTrips([trip.id], null)}
              rightSwipe={rightSwipeFor(trip)}>
              <Card padded raised className={`!p-3 transition-shadow ${picked.includes(trip.id) ? 'ring-2 !ring-accent' : ''}`}>
                <div className="flex items-center gap-3">
                  <button onClick={() => toggle(trip.id)} aria-pressed={picked.includes(trip.id)} className={`-m-2 flex size-10 shrink-0 items-center justify-center rounded-lg transition active:scale-90 active:bg-stone-100 dark:active:bg-stone-800`} aria-label="Select trip">
                    <span className={`flex size-6 items-center justify-center rounded-md ring-1 ${picked.includes(trip.id) ? 'bg-accent text-on-accent ring-accent' : 'ring-stone-300 dark:ring-stone-600'}`}>
                    <AnimatePresence>
                      {picked.includes(trip.id) && (
                        <motion.span key="tick" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={popSpring}>
                          <Check size={14} weight="bold" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    </span>
                  </button>
                  <button className="group -my-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-accent-strong active:scale-[0.98] active:bg-accent-soft dark:hover:bg-stone-800 dark:active:bg-accent-soft"
                    onPointerEnter={event => { if (event.pointerType === 'mouse') prefetch.schedule(trip.id) }}
                    onPointerLeave={prefetch.cancel} onBlur={prefetch.cancel} onFocus={() => prefetch.schedule(trip.id)}
                    onPointerDown={() => prefetch.prepare(trip.id)} aria-haspopup="dialog" onClick={() => setPreview(trip)}>
                    <span className="rounded-lg bg-accent-soft p-2 text-accent-strong"><MapTrifold size={18} weight="duotone" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="num truncate text-sm font-medium">{tripTitle(trip)}</div>
                      <div className="num truncate text-xs text-stone-500">
                        {/* with its places as the title, when it was moves to this line */}
                        {[tripPlaces(trip) ? tripWhen(trip) : null, movementLabel(trip), trip.category].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <CaretRight size={16} className="shrink-0 text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-accent-strong" />
                  </button>
                </div>
                {picked.length === 0 && (
                  <div className="mt-2 flex flex-wrap gap-2 pl-9">
                    {assignmentOptions(trip)}
                  </div>
                )}
              </Card>
            </SwipeRow>
            </motion.div>
          ))}
          </AnimatePresence>
        </div>
      ))}
      <AnimatePresence>
        {preview && (
          <TripSheet key={preview.id} trip={preview} movement={movementLabel(preview)} onClose={() => setPreview(null)}>
            {picked.length === 0 && (
              <footer className="border-t border-stone-200 pt-4 dark:border-stone-800">
                <p className="mb-2.5 text-xs font-medium text-stone-500">Assign trip</p>
                <div className="flex flex-wrap gap-2">{assignmentOptions(preview)}</div>
              </footer>
            )}
          </TripSheet>
        )}
      </AnimatePresence>
    </Section>
  )
}
