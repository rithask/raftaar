import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { refresh } from '@/lib/queries'
import { TripQueue } from '@/lib/tripQueue'

const QueueContext = createContext<TripQueue | null>(null)

export function useTripQueue() {
  const queue = useContext(QueueContext)
  if (!queue) throw new Error('Trip queue requires a signed-in account')
  return queue
}

function useQueuedAssignments() {
  const queue = useTripQueue()
  return useSyncExternalStore(queue.subscribe, queue.getSnapshot)
}

export function useQueuedTrips() {
  const entries = useQueuedAssignments()
  return useMemo(() => new Set(entries.flatMap(entry => entry.error ? [] : entry.tripIds)), [entries])
}

export function TripQueueProvider({ username, children }: { username: string; children: ReactNode }) {
  const queue = useMemo(() => new TripQueue(username), [username])
  const queryClient = useQueryClient()

  useEffect(() => {
    const controller = new AbortController()
    async function refreshInbox() {
      await Promise.all(refresh.inbox.map(queryKey => queryClient.invalidateQueries({ queryKey })))
    }
    const send = () => void queue.flush(refreshInbox, controller.signal)
    const timer = window.setInterval(send, 30_000)
    window.addEventListener('online', send)
    send()
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('online', send)
    }
  }, [queue, queryClient])

  return <QueueContext.Provider value={queue}>{children}</QueueContext.Provider>
}

export function QueuedTrips() {
  const queue = useTripQueue()
  const entries = useQueuedAssignments()
  return entries.map(entry => (
    <div key={entry.key} role="status" className="mb-3 flex items-center gap-3 rounded-xl bg-accent-soft p-3 text-sm">
      <span className="flex-1">{entry.tripIds.length} trip{entry.tripIds.length === 1 ? '' : 's'} · {
        entry.error ?? (queue.isSending(entry.key) ? 'Syncing…' : 'Saved on this device. Will sync when connected.')
      }</span>
      <button disabled={queue.isSending(entry.key)} className="font-semibold underline" onClick={() => queue.discard(entry.key)}>
        {entry.error ? 'Dismiss' : 'Cancel'}
      </button>
    </div>
  ))
}
