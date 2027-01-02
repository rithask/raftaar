import { km } from '@/lib/format'
import { Card } from '@/ui'
import { Distribution } from './Distribution'
import type { Activity } from './activity'

export function DrivingPatterns({ trips }: { trips: Activity[] }) {
  if (!trips.length) return null
  const weekdays = Array<number>(7).fill(0)
  const periods = Array<number>(4).fill(0)
  for (const trip of trips) {
    weekdays[new Date(trip.day).getUTCDay()] += trip.distance
    periods[Math.floor((trip.hour ?? 0) / 6)] += trip.distance
  }
  return (
    <Card padded>
      <h2 className="mb-4 font-semibold">Driving patterns</h2>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-1">
        <Distribution labels={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']} values={weekdays} format={km} />
        <Distribution labels={['00–06 h', '06–12 h', '12–18 h', '18–24 h']} values={periods} format={km} />
      </div>
    </Card>
  )
}
