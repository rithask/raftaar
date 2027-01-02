import { RouteRules } from './RouteRules'
import { ExpenseSchedules } from './ExpenseSchedules'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSave } from '@/lib/useSave'
import { Card, ErrorText, Toggle } from '@/ui'

const routeSettings = ['automation', 'routes'] as const

export function Automation() {
  const routes = useQuery({ queryKey: routeSettings, queryFn: ({ signal }) => api<boolean>('/automation/routes', { signal }) })
  const change = useSave((enabled: boolean) => api('/automation/routes', { method: 'PUT', body: enabled }), {
    refresh: [routeSettings], done: 'Route preference saved',
  })
  return (
    <div className="space-y-4">
      <Card padded className="space-y-3">
        <Toggle checked={change.isPending ? change.variables : !!routes.data}
          onChange={enabled => { if (!change.isPending && routes.data !== undefined) change.mutate(enabled) }}
          label="Assign familiar routes" hint="Only new imports with the required number of matching manual trips, all on the same active vehicle." />
        <p className="text-sm text-caption">Review decisions in Inbox → Done. Restore a trip to undo an assignment.</p>
        <ErrorText error={change.error ?? routes.error} />
      </Card>
      <RouteRules />
      <ExpenseSchedules />
    </div>
  )
}
