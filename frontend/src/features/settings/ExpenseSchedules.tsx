import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/lib/api'
import { date, money, today } from '@/lib/format'
import { refresh, useVehicles } from '@/lib/queries'
import { useSave } from '@/lib/useSave'
import { Button, Card, ErrorText, Field, Input, Select } from '@/ui'

const endpoint = '/automation/expenses'
const scheduleKey = ['expense-schedules'] as const
interface Schedule {
  id: number
  vehicleId: number
  title: string
  nextDue: string
  amount: number
  intervalMonths: number
}

export function ExpenseSchedules() {
  const vehicles = useVehicles()
  const schedules = useQuery({ queryKey: scheduleKey, queryFn: ({ signal }) => api<Schedule[]>(endpoint, { signal }) })
  const [adding, setAdding] = useState(false)
  const save = useSave((body: object) => api(endpoint, { body }), {
    refresh: [scheduleKey, ...refresh.vehicleRecords], onDone: () => setAdding(false), done: 'Schedule created',
  })
  const stop = useSave((identifier: number) => api(endpoint + '/' + identifier, { method: 'DELETE' }), {
    refresh: [scheduleKey], done: 'Future entries stopped',
  })
  const active = vehicles.data?.filter(vehicle => !vehicle.archived) ?? []
  return (
    <Card padded className="space-y-4">
      <h3 className="font-semibold">Recurring expenses</h3>
      <p className="text-sm text-caption">Automatically log a fixed expense when due. Stopping a schedule keeps past entries.</p>
      {schedules.data?.map(schedule => (
        <div key={schedule.id} className="flex items-center gap-2 border-t border-divider pt-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{schedule.title} · {money(schedule.amount)}</p>
            <p className="text-xs text-caption">{vehicles.data?.find(vehicle => vehicle.id === schedule.vehicleId)?.name} · Next {date(schedule.nextDue)}</p>
          </div>
          <Button variant="ghost" disabled={stop.isPending} onClick={() => stop.mutate(schedule.id)}>Stop</Button>
        </div>
      ))}
      {adding ? (
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault()
          const values = Object.fromEntries(new FormData(event.currentTarget))
          save.mutate({ ...values, vehicleId: Number(values.vehicleId), intervalMonths: Number(values.intervalMonths), amount: Number(values.amount) })
        }}>
          <Field label="Vehicle"><Select name="vehicleId">{active.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}</Select></Field>
          <Field label="Expense name"><Input required name="title" placeholder="Monthly parking" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount"><Input required type="number" name="amount" min="0.01" step="0.01" /></Field>
            <Field label="Category"><Select name="category">
              <option value="PARKING">Parking</option><option value="INSURANCE">Insurance</option>
              <option value="TAX">Tax</option><option value="OTHER">Other</option>
            </Select></Field>
            <Field label="First due"><Input type="date" required name="firstDue" min={today()} defaultValue={today()} /></Field>
            <Field label="Repeat"><Select name="intervalMonths">
              <option value="1">Monthly</option><option value="3">Quarterly</option><option value="12">Yearly</option>
            </Select></Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" busy={save.isPending}>Create schedule</Button>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </form>
      ) : <Button disabled={!active.length} onClick={() => setAdding(true)}>New schedule</Button>}
      <ErrorText error={schedules.error ?? save.error ?? stop.error} />
    </Card>
  )
}
