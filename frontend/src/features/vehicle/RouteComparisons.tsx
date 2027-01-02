import { useState } from 'react'
import { dateTime, km } from '@/lib/format'
import type { Trip } from '@/lib/types'
import { Card } from '@/ui'

function place(name: string | null, latitude: number | null, longitude: number | null) {
  if (name?.trim()) return name.trim()
  return latitude != null && longitude != null ? latitude.toFixed(3) + ', ' + longitude.toFixed(3) : ''
}

export function RouteComparisons({ trips }: { trips: Trip[] }) {
  const [choice, select] = useState('')
  const destinations = new Map<string, number>()
  const routes = new Map<string, Trip[]>()
  for (const trip of trips) {
    const start = place(trip.startPlace, trip.startLat, trip.startLon)
    const end = place(trip.endPlace, trip.endLat, trip.endLon)
    if (!end) continue
    destinations.set(end, (destinations.get(end) ?? 0) + 1)
    if (!start) continue
    const route = start + ' → ' + end
    if (!routes.has(route)) routes.set(route, [])
    routes.get(route)?.push(trip)
  }
  const frequent = [...destinations].filter(([, visits]) => visits >= 2).sort((first, second) => second[1] - first[1])
  if (!frequent.length) return null
  const repeated = [...routes].filter(([, journeys]) => journeys.length >= 2)
  const selected = repeated.find(([route]) => route === choice) ?? repeated[0]
  return (
    <Card padded>
      <details className="space-y-3 text-sm">
        <summary className="cursor-pointer font-medium">Frequent destinations · loaded trips</summary>
        {frequent.slice(0, 5).map(([name, visits]) => <p key={name} className="flex justify-between gap-3">
          <span className="truncate">{name}</span><span className="num shrink-0 text-caption">{visits} visits</span>
        </p>)}
        {selected && <>
          <select aria-label="Compare route" value={selected[0]} onChange={event => select(event.target.value)}
            className="w-full truncate rounded-xl bg-stone-500/10 p-3">
            {repeated.map(([route]) => <option key={route}>{route}</option>)}
          </select>
          {selected[1].slice(0, 6).map(trip => <p key={trip.id} className="num flex justify-between gap-2 text-xs">
            <span>{dateTime(trip.startedAt)}</span>
            <span>{km(trip.distanceM / 1000)} · {Math.round((Date.parse(trip.endedAt) - Date.parse(trip.startedAt)) / 60000)} min</span>
          </p>)}
        </>}
      </details>
    </Card>
  )
}
