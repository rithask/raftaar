import { CalendarDots, TrendDown, TrendUp } from '@phosphor-icons/react'
import type { FuelRow, Summary } from '@/lib/types'
import { date, km } from '@/lib/format'
import { Card } from '@/ui'

function median(values: number[]) {
  const sorted = values.toSorted((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  return (sorted[middle] + sorted[sorted.length - 1 - middle]) / 2
}

function nextFill(fills: FuelRow[], pace: number | null) {
  if (!pace || pace <= 0 || fills.length < 4) return null
  const recent = fills.slice(0, 9)
  const gaps = recent.slice(1).flatMap((previous, index) => {
    const current = recent[index].entry
    const distance = current.odometer - previous.entry.odometer
    return distance > 0 && !current.missedPrevious ? [distance] : []
  })
  if (gaps.length < 3) return null
  const distance = median(gaps)
  const expected = new Date(recent[0].entry.filledAt)
  expected.setDate(expected.getDate() + Math.round(distance / pace))
  return { expected, distance }
}

function mileageTrend(summary: Summary) {
  const history = summary.economyHistory.slice(-9).map(stretch => stretch.kmPerUnit)
  if (history.length < 4) return null
  const baseline = median(history.slice(0, -1))
  if (!baseline) return null
  const difference = Math.round((history[history.length - 1] / baseline - 1) * 100)
  return { difference, unusual: Math.abs(difference) >= 20 }
}

export function FuelForecast({ fills, summary }: { fills: FuelRow[]; summary: Summary }) {
  const prediction = nextFill(fills, summary.odometer.kmPerDay)
  const trend = mileageTrend(summary)
  if (summary.vehicle.archived || (!prediction && !trend)) return null
  const Direction = trend && trend.difference < 0 ? TrendDown : TrendUp
  return (
    <Card padded className="space-y-3 text-sm">
      {prediction && (
        <div className="flex items-start gap-3">
          <CalendarDots size={21} className="text-accent-strong" />
          <div>
            <p className="font-semibold">Next fill around {date(prediction.expected.toISOString())}</p>
            <p className="text-xs text-stone-500">Typical gap of {km(prediction.distance)} at your daily pace</p>
          </div>
        </div>
      )}
      {trend && (
        <div className="flex items-start gap-3">
          <Direction size={21} className={trend.unusual ? 'text-amber-600' : 'text-accent-strong'} />
          <div>
            <p className="font-semibold">{trend.unusual ? 'Unusual mileage' : 'Latest mileage'} · {trend.difference > 0 ? '+' : ''}{trend.difference}%</p>
            <p className="text-xs text-stone-500">Compared with the median of up to eight previous full-tank intervals</p>
          </div>
        </div>
      )}
    </Card>
  )
}

export function MaintenanceForecast({ summary }: { summary: Summary }) {
  const upcoming = summary.reminders.flatMap(({ reminder, status }) => {
    if (!reminder.active || !status.projectedOn || !status.kmLeft || status.kmLeft <= 0) return []
    return [{ name: reminder.title, projected: status.projectedOn, remaining: status.kmLeft }]
  }).sort((first, second) => first.projected.localeCompare(second.projected))
  if (!upcoming.length || summary.vehicle.archived) return null
  return (
    <Card padded className="space-y-2">
      <h3 className="font-semibold">At your current driving pace</h3>
      {upcoming.slice(0, 3).map((item, index) => (
        <div key={index} className="flex justify-between gap-3 text-sm">
          <span className="truncate">{item.name}</span>
          <span className="shrink-0 text-stone-500">{km(item.remaining)} · {date(item.projected)}</span>
        </div>
      ))}
    </Card>
  )
}
