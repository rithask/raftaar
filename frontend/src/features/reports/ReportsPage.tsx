import { ActivityCalendar } from './ActivityCalendar'
import { ServiceTrends } from './ServiceTrends'
import { FuelTrends } from './FuelTrends'
import { DrivingPatterns } from './DrivingPatterns'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/lib/api'
import { km, money } from '@/lib/format'
import { keys, useVehicles } from '@/lib/queries'
import { Card, ErrorText, PageHeader, PageSkeleton } from '@/ui'

export interface Activity {
  day: string
  kind: 'Fuel' | 'Trip' | 'Service' | 'Expense'
  title: string | null
  amount: number
  price: number | null
  distance: number
  hour: number | null
  odometer: number | null
}

export const months = Array.from({ length: 12 }, (_, index) =>
  new Date(2000, index).toLocaleString('en', { month: 'short' }))

const selector = 'min-w-0 rounded-xl bg-panel px-3 py-2.5 text-sm font-medium shadow-sm'

export default function ReportsPage() {
  const vehicles = useVehicles()
  const today = new Date()
  const [year, setYear] = useState(today.getFullYear())
  const [month, setMonth] = useState(0)
  const [selection, selectVehicle] = useState<number>()
  const vehicleId = selection ?? vehicles.data?.[0]?.id
  const report = useQuery({
    queryKey: [...keys.vehiclePages, vehicleId, 'reports', year],
    queryFn: ({ signal }) => api<Activity[]>(`/vehicles/${vehicleId}/reports?year=${year}`, { signal }),
    enabled: !!vehicleId,
  })
  const activities = (report.data ?? []).filter(activity => !month || Number(activity.day.slice(5, 7)) === month)
  const spending = activities.reduce((total, activity) => total + activity.amount, 0)
  const trips = activities.filter(activity => activity.kind === 'Trip')
  const distance = trips.reduce((total, trip) => total + trip.distance, 0)
  const elapsedMonths = month ? 1 : year === today.getFullYear() ? today.getMonth() + 1 : 12

  return (
    <div className="space-y-5">
      <PageHeader title="Reports" />
      <div className="flex gap-2">
        <select aria-label="Report vehicle" className={selector + ' flex-1'} value={vehicleId}
          onChange={event => selectVehicle(Number(event.target.value))}>
          {vehicles.data?.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}
        </select>
        <select aria-label="Report year" className={selector} value={year} onChange={event => setYear(Number(event.target.value))}>
          {Array.from({ length: 51 }, (_, index) => <option key={index}>{today.getFullYear() - index}</option>)}
        </select>
        <select aria-label="Report month" className={selector} value={month} onChange={event => setMonth(Number(event.target.value))}>
          <option value={0}>All year</option>
          {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select>
      </div>
      <ErrorText error={vehicles.error ?? report.error} />
      {vehicles.isLoading || report.isLoading ? <PageSkeleton /> : !activities.length ?
        <p className="py-12 text-center text-caption">No activity for this period</p> : <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Object.entries({ Spending: money(spending), Distance: km(distance), Trips: trips.length,
              'Next 12 months': money(spending * 12 / elapsedMonths) }).map(([label, value]) =>
              <Card padded key={label}>
                <p className="text-xs text-caption">{label}</p>
                <p className="num mt-1 break-words text-lg font-semibold">{value}</p>
              </Card>)}
          </div>
          <p className="text-xs text-caption">Projection uses spending across {elapsedMonths} calendar {elapsedMonths === 1 ? 'month' : 'months'}, including partial months and one-off costs.</p>
          <DrivingPatterns trips={trips} />
          <FuelTrends activities={activities} />
          <ServiceTrends activities={activities} />
          <ActivityCalendar key={`${vehicleId}-${year}-${month}`} activities={activities} />
        </>}
    </div>
  )
}
