import { date, km, money } from '@/lib/format'
import { Card } from '@/ui'
import { Distribution } from './Distribution'
import type { Activity } from './ReportsPage'

export function ServiceTrends({ activities }: { activities: Activity[] }) {
  const services = activities.filter(activity => activity.kind === 'Service')
  if (!services.length) return null
  const monthly = new Map<string, number>()
  for (const service of services) {
    const month = new Date(service.day).toLocaleString('en', { month: 'short', timeZone: 'UTC' })
    monthly.set(month, (monthly.get(month) ?? 0) + service.amount)
  }
  return (
    <Card padded className="space-y-3">
      <h2 className="font-semibold">Maintenance costs and intervals</h2>
      <Distribution labels={[...monthly.keys()]} values={[...monthly.values()]} format={money} />
      {services.map((service, index) => {
        const previous = services[index - 1]
        const distance = previous?.odometer != null && service.odometer != null ? service.odometer - previous.odometer : null
        return (
          <div className="border-t border-divider pt-3 text-sm" key={index}>
            <span className="float-right">{money(service.amount)}</span>
            <p>{service.title}</p>
            <p className="text-xs text-caption">{date(service.day)}
              {previous && ` · ${(Date.parse(service.day) - Date.parse(previous.day)) / 86400000} days since last service`}
              {distance != null && distance >= 0 && ' · ' + km(distance)}
            </p>
          </div>
        )
      })}
    </Card>
  )
}
