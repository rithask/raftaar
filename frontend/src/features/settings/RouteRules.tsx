import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { useSave } from '@/lib/useSave'
import { Button, Card, ErrorText, Field, Select } from '@/ui'

const endpoint = '/automation/routes'
const settingsKey = ['route-rules'] as const
interface Decision { occurredAt: string; vehicle: string; detail: string }

export function RouteRules() {
  const [selection, select] = useState<number>()
  const saved = useQuery({ queryKey: settingsKey, queryFn: () => api<number>(endpoint + '/minimum') })
  const minimum = selection ?? saved.data
  const preview = useQuery({
    queryKey: [...settingsKey, 'preview', minimum], enabled: !!minimum,
    queryFn: () => api<number>(endpoint + '/preview?minimum=' + minimum),
  })
  const history = useQuery({ queryKey: [...settingsKey, 'events'], queryFn: () => api<Decision[]>(endpoint + '/history') })
  const save = useSave((value: number) => api(endpoint + '/minimum', { method: 'PUT', body: value }), {
    refresh: [settingsKey], done: 'Threshold saved',
  })
  return (
    <Card padded className="space-y-3">
      <Field label="Matching trips required">
        <Select value={minimum} onChange={event => select(Number(event.target.value))}>
          {[5, 8, 10, 15, 20, 30, 50].map(value => <option key={value}>{value}</option>)}
        </Select>
      </Field>
      {preview.data != null && <p className="text-sm text-caption">Preview · {preview.data} pending trips would match. Only future imports are automated.</p>}
      <Button disabled={!minimum || minimum === saved.data} busy={save.isPending} onClick={() => minimum && save.mutate(minimum)}>Save threshold</Button>
      <details className="border-t border-divider pt-3 text-sm">
        <summary className="cursor-pointer font-medium">Automation history</summary>
        {!history.data?.length && <p className="mt-2 text-caption">No decisions recorded yet.</p>}
        {history.data?.map((event, index) => <div key={index} className="mt-3">
          <p>{event.vehicle} · {event.detail}</p><p className="text-xs text-caption">{dateTime(event.occurredAt)}</p>
        </div>)}
      </details>
      <ErrorText error={saved.error ?? preview.error ?? history.error ?? save.error} />
    </Card>
  )
}
