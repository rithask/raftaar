import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { keys } from '@/lib/queries'
import { Button, Card, ErrorText } from '@/ui'

interface SyncRun {
  integration: string
  completedAt: string
  successful: boolean
  detail: string
}

export function SyncHistory({ retry, running }: { retry: (integration: string) => void; running: boolean }) {
  const history = useQuery({
    queryKey: [...keys.integrations, 'history'],
    queryFn: ({ signal }) => api<SyncRun[]>('/integrations/history', { signal }),
  })
  return (
    <Card padded>
      <details>
        <summary className="cursor-pointer font-semibold">Sync history</summary>
        <ErrorText error={history.error} />
        {!history.data?.length && <p className="mt-3 text-sm text-caption">Runs will appear here after the next sync.</p>}
        {history.data?.map((run, index) => (
          <div key={run.completedAt + index} className="mt-3 border-t border-divider pt-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold capitalize">{run.integration}</span>
              <span className="text-xs text-caption">{dateTime(run.completedAt)}</span>
            </div>
            <p className={run.successful ? 'text-caption' : 'text-red-600 dark:text-red-300'}>{run.detail}</p>
            {!run.successful && <Button variant="ghost" disabled={running} onClick={() => retry(run.integration)}>Retry sync</Button>}
          </div>
        ))}
      </details>
    </Card>
  )
}
