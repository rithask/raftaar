import { useQuery } from '@tanstack/react-query'
import { useSave } from '@/lib/useSave'
import { api } from '@/lib/api'
import { Button, Card, ErrorText, Field, Select } from '@/ui'

interface Preferences { monthly: boolean; quietStart: number; quietEnd: number; zone: string }
const deliveryKey = ['delivery'] as const

export function DeliveryPreferences() {
  const preferences = useQuery({ queryKey: deliveryKey, queryFn: () => api<Preferences>('/delivery') })
  const save = useSave((choices: Preferences) => api('/delivery', { method: 'PUT', body: choices }), {
    refresh: [deliveryKey], done: 'Notification preferences saved',
  })
  const current = preferences.data
  if (!current) return <ErrorText error={preferences.error} />
  return (
    <Card padded>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        save.mutate({ ...current, monthly: values.has('monthly'), quietStart: Number(values.get('quietStart')), quietEnd: Number(values.get('quietEnd')) })
      }}>
        <h3 className="font-semibold">Delivery schedule</h3>
        <label className="flex items-center gap-3 text-sm"><input name="monthly" type="checkbox" defaultChecked={current.monthly} />
          Send last month’s distance and spending to enabled destinations</label>
        <div className="grid grid-cols-2 gap-3">
          {(['quietStart', 'quietEnd'] as const).map(key => (
            <Field key={key} label={key === 'quietStart' ? 'Quiet from' : 'Until'}>
              <Select name={key} defaultValue={current[key]}>
                {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>)}
              </Select>
            </Field>
          ))}
        </div>
        <p className="text-xs text-caption">{current.zone} · Use equal hours to disable quiet time. Manual tests still send immediately.</p>
        <Button type="submit" busy={save.isPending}>Save delivery schedule</Button>
        <ErrorText error={save.error} />
      </form>
    </Card>
  )
}
