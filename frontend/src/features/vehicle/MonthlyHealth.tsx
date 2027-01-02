import { money } from '@/lib/format'
import type { Summary } from '@/lib/types'
import { Card } from '@/ui'

export function MonthlyHealth({ summary }: { summary: Summary }) {
  const months = summary.monthly
  const previous = months.slice(-7, -1)
  const costs = previous.map(month => month.fuel + month.service + month.other)
  const baseline = costs.reduce((total, cost) => total + cost, 0) / costs.length
  const current = summary.costs.thisMonth
  const economy = summary.economyHistory.slice(-6).map(stretch => stretch.kmPerUnit)
  const decline = economy.length === 6 && Math.max(...economy.slice(3)) < Math.min(...economy.slice(0, 3)) * 0.9
  const unusual = costs.length >= 3 && baseline > 0 && current > baseline * 1.5
  const due = summary.reminders.filter(({ status }) => status.state === 'OVERDUE' || status.state === 'DUE_SOON').length
  return (
    <Card padded className="space-y-2 text-sm">
      <h3 className="font-semibold">This month · {summary.vehicle.name}</h3>
      <p>{money(current)} spent · {due} reminders due soon or overdue</p>
      {unusual && <p className="text-amber-700 dark:text-amber-300">Spending is over 50% above the previous {costs.length} months’ average of {money(baseline)}.</p>}
      {decline && <p className="text-amber-700 dark:text-amber-300">Mileage fell more than 10% across three consecutive full-tank intervals compared with the preceding three.</p>}
    </Card>
  )
}
