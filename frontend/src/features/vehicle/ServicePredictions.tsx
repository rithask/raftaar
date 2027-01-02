import { date, km } from '@/lib/format'
import type { ServiceRow, Summary } from '@/lib/types'
import { Card } from '@/ui'

function servicePredictions(services: ServiceRow[], summary: Summary) {
  const pace = summary.odometer.kmPerDay
  const reading = summary.odometer.estimated ?? summary.odometer.known
  if (!pace || pace <= 0 || !reading) return []
  const groups = new Map<string, number[]>()
  for (const { record } of services) {
    if (record.odometer == null) continue
    const key = record.title.trim().toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)?.push(record.odometer)
  }
  return Array.from(groups).flatMap(([name, readings]) => {
    const recent = readings.sort((first, second) => second - first).slice(0, 5)
    if (recent.length < 3) return []
    const interval = (recent[0] - recent[recent.length - 1]) / (recent.length - 1)
    if (interval <= 0) return []
    const days = Math.ceil((recent[0] + interval - reading) / pace)
    const expected = new Date()
    expected.setDate(expected.getDate() + Math.max(days, 0))
    return [{ name, days, expected, interval }]
  }).sort((first, second) => first.days - second.days)
}

export function ServicePredictions({ summary, services }: { summary: Summary; services: ServiceRow[] }) {
  const predictions = servicePredictions(services, summary)
  if (!predictions.length || summary.vehicle.archived) return null
  return (
    <Card padded className="space-y-2 text-sm">
      <h3 className="font-semibold">Based on past service intervals</h3>
      {predictions.slice(0, 3).map(item => <div className="flex justify-between gap-3" key={item.name}>
        <span className="capitalize">{item.name} · {km(item.interval)}</span>
        <span>{item.days <= 0 ? 'Review now' : date(item.expected.toISOString())}</span>
      </div>)}
      <p className="text-xs text-caption">Estimates use your driving pace. Follow the manufacturer’s service schedule.</p>
    </Card>
  )
}
