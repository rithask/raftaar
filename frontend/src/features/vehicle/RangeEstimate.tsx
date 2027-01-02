import { km, n1 } from '@/lib/format'
import type { Summary } from '@/lib/types'
import { Card } from '@/ui'

export function RangeEstimate({ summary }: { summary: Summary }) {
  const capacity = summary.vehicle.tankCapacity
  const economy = summary.averageEconomy
  const reading = summary.odometer.estimated ?? summary.odometer.known
  const fill = summary.lastFill
  if (!capacity || !economy || !fill?.fullTank || !reading || reading < fill.odometer || summary.vehicle.archived) return null
  const remaining = Math.max(0, capacity - (reading - fill.odometer) / economy)
  return (
    <Card padded className="space-y-2">
      <div className="flex justify-between gap-3 text-sm font-semibold">
        <span>Estimated range · {km(remaining * economy)}</span>
        <span className="num">{n1(remaining)} {summary.unit}</span>
      </div>
      <div className="h-1.5 rounded-full bg-stone-500/10">
        <div className="h-full rounded-full bg-accent-strong" style={{ width: remaining / capacity * 100 + '%' }} />
      </div>
      <p className="text-xs text-caption">Based on average mileage and {km(reading - fill.odometer)} tracked since the last full tank. Check the fuel gauge before driving.</p>
    </Card>
  )
}
