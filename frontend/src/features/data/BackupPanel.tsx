import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { useSave } from '@/lib/useSave'
import { Button, Card, ErrorText, Field, Select } from '@/ui'

interface BackupStatus {
  keepCount: number
  requested: boolean
  online: boolean
  verifiedAt: string | null
  failedAt: string | null
}

const backupKey = ['backups'] as const

export function BackupPanel() {
  const status = useQuery({ queryKey: backupKey, queryFn: () => api<BackupStatus>('/backups'), refetchInterval: 30000 })
  const request = useSave(() => api('/backups', { method: 'POST' }), { refresh: [backupKey], done: 'Backup requested' })
  const retention = useSave((count: number) => api('/backups', { method: 'PUT', body: count }), {
    refresh: [backupKey], done: 'Retention saved',
  })
  const current = status.data
  return (
    <Card padded className="space-y-3">
      <h3 className="font-semibold">Verified database backups</h3>
      {current?.verifiedAt && <p className="text-sm">Last verified · {dateTime(current.verifiedAt)}</p>}
      {current?.failedAt && <p role="alert">Backup failed · {dateTime(current.failedAt)}</p>}
      {current && !current.online && <p className="text-sm text-caption">Worker offline. Start the optional backup service to schedule daily restore checks.</p>}
      {current && <>
        <Button disabled={!current.online || current.requested} busy={request.isPending} onClick={() => request.mutate(undefined)}>
          {current.requested ? 'Backup queued' : 'Back up now'}
        </Button>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault()
          const count = Number(new FormData(event.currentTarget).get('count'))
          if (count && !confirm(`Delete older archives after the next verified backup and keep only the latest ${count}?`)) return
          retention.mutate(count)
        }}>
          <Field label="Keep verified backups">
            <Select key={current.keepCount} name="count" defaultValue={current.keepCount}>
              <option value={0}>Keep all</option>
              {[7, 14, 30, 90, 365].map(count => <option key={count} value={count}>Latest {count}</option>)}
            </Select>
          </Field>
          <Button type="submit" busy={retention.isPending}>Save retention</Button>
        </form>
      </>}
      <ErrorText error={status.error ?? request.error ?? retention.error} />
    </Card>
  )
}
