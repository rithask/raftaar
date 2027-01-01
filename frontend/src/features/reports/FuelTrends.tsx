import { money2 } from '@/lib/format'
import { Card } from '@/ui'
import { Distribution } from './Distribution'
import type { Activity } from './ReportsPage'

function averages(prices: Map<string, number[]>) {
  return Array.from(prices, ([name, samples]) => ({
    name, visits: samples.length, average: samples.reduce((total, price) => total + price, 0) / samples.length,
  }))
}

export function FuelTrends({ activities }: { activities: Activity[] }) {
  const stations = new Map<string, number[]>()
  const months = new Map<string, number[]>()
  for (const activity of activities) {
    if (activity.price == null) continue
    const month = new Date(activity.day).toLocaleString('en', { month: 'short', timeZone: 'UTC' })
    const station = activity.title?.trim().toLocaleLowerCase()
    if (!months.has(month)) months.set(month, [])
    months.get(month)?.push(activity.price)
    if (!station) continue
    if (!stations.has(station)) stations.set(station, [])
    stations.get(station)?.push(activity.price)
  }
  if (!months.size) return null
  const trend = averages(months)
  const frequent = averages(stations).filter(station => station.visits >= 2)
    .sort((first, second) => first.average - second.average).slice(0, 5)
  return (
    <Card padded className="space-y-3">
      <h2 className="font-semibold">Average fuel price per unit</h2>
      <Distribution labels={trend.map(month => month.name)} values={trend.map(month => month.average)} format={money2} />
      {!!frequent.length && <h3 className="pt-2 text-sm font-medium">Lowest prices · repeat visits</h3>}
      {frequent.map(station => (
        <div key={station.name} className="flex gap-2 text-sm">
          <span className="flex-1 truncate capitalize">{station.name}</span>
          <span className="text-caption">{station.visits} fills</span>
          <span className="num">{money2(station.average)}</span>
        </div>
      ))}
    </Card>
  )
}
