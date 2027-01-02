import { ResolveRecord } from './ResolveRecord'
import { CloudArrowUp } from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { recordsChanged, recordStore } from '@/lib/recordSync'
import { refresh } from '@/lib/queries'

const recordLabels = { services: 'Service', expenses: 'Expense', odometer: 'Reading' }

export function RecordSyncStatus({ username }: { username: string }) {
  const client = useQueryClient()
  const [sending, setSending] = useState(false)
  const records = useQuery({
    queryKey: ['waiting-records', username],
    queryFn: async () => (await recordStore()).waitingRecords(username),
    networkMode: 'always',
  })
  const { refetch } = records
  useEffect(() => {
    let active = true
    let busy = false
    function refreshViews() {
      void refetch()
      for (const queryKey of refresh.vehicleRecords) void client.invalidateQueries({ queryKey })
    }
    async function send() {
      if (!navigator.onLine || busy) return
      busy = true
      try {
        const storage = await recordStore()
        const entries = await storage.waitingRecords(username)
        if (!active || !entries.some(entry => !entry.error)) return
        setSending(true)
        if (await storage.syncRecords(username)) refreshViews()
      } catch {
        // Keep the durable records until the next online or foreground event.
      } finally {
        busy = false
        if (active) {
          setSending(false)
          void refetch()
        }
      }
    }
    const reload = () => void refetch()
    const handleMessage = (event: MessageEvent) => {
      if (event.data === recordsChanged) refreshViews()
    }
    window.addEventListener(recordsChanged, reload)
    window.addEventListener('online', send)
    window.addEventListener('focus', send)
    navigator.serviceWorker?.addEventListener('message', handleMessage)
    const timer = window.setInterval(send, 30_000)
    void send()
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener(recordsChanged, reload)
      window.removeEventListener('online', send)
      window.removeEventListener('focus', send)
      navigator.serviceWorker?.removeEventListener('message', handleMessage)
    }
  }, [client, username, refetch])

  if (!records.data?.length) return null
  return (
    <section role="status" className="mb-4 space-y-2 rounded-2xl bg-accent-soft p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold"><CloudArrowUp size={18} />
        {sending ? 'Syncing records…' : 'Saved on this device'}
      </h2>
      {records.data.map(record => (
        <div key={record.identifier} className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span>{recordLabels[record.kind]} · {record.error ?? 'Waiting to sync'}</span>
            {record.error && <ResolveRecord record={record} refresh={() => {
              void refetch()
              for (const queryKey of refresh.vehicleRecords) void client.invalidateQueries({ queryKey })
            }} />}
          </div>
          <button disabled={sending} className="font-medium underline" onClick={async () => {
            await (await recordStore()).discardRecord(record.identifier)
            void refetch()
          }}>Discard</button>
        </div>
      ))}
    </section>
  )
}
