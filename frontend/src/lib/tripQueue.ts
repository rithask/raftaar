import { api, ApiError } from './api'

export interface TripAssignment {
  tripIds: number[]
  vehicleId: number | null
}

interface QueuedAssignment extends TripAssignment {
  key: string
  error?: string
}

const storagePrefix = 'raftaar:trip-assignment:'

/** One entry per batch prevents two tabs from overwriting each other's pending decisions. */
export class TripQueue {
  private readonly prefix: string
  private readonly listeners = new Set<() => void>()
  private entries: QueuedAssignment[] = []
  private sending: string | null = null

  constructor(username: string) {
    this.prefix = storagePrefix + encodeURIComponent(username) + ':'
    this.reload()
  }

  private reload = () => {
    try {
      this.entries = Object.keys(localStorage)
        .filter(key => key.startsWith(this.prefix))
        .sort()
        .map(key => ({ ...JSON.parse(localStorage.getItem(key)!), key }))
    } catch {
      // Storage can be blocked. Enqueue still requires a successful durable write.
    }
    this.listeners.forEach(listener => listener())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    window.addEventListener('storage', this.reload)
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) window.removeEventListener('storage', this.reload)
    }
  }

  getSnapshot = () => this.entries

  enqueue(assignment: TripAssignment) {
    const key = this.prefix + Date.now() + ':' + crypto.randomUUID()
    try {
      localStorage.setItem(key, JSON.stringify(assignment))
    } catch {
      throw new Error('Device storage unavailable. Reconnect to save this trip.')
    }
    this.reload()
  }

  discard(key: string) {
    if (this.sending === key) return
    localStorage.removeItem(key)
    this.reload()
  }

  isSending(key: string) {
    return this.sending === key
  }

  async flush(refresh: () => Promise<void>, signal: AbortSignal) {
    if (this.sending || !navigator.onLine) return
    for (const entry of this.entries) {
      if (signal.aborted) break
      if (entry.error || !localStorage.getItem(entry.key)) continue
      this.sending = entry.key
      this.reload()
      try {
        await api('/trips/assign-queued', { body: { tripIds: entry.tripIds, vehicleId: entry.vehicleId } })
        localStorage.removeItem(entry.key)
        await refresh()
      } catch (error) {
        if (!(error instanceof ApiError) || [0, 401, 429].includes(error.status) || error.status >= 500) break
        localStorage.setItem(entry.key, JSON.stringify({ ...entry, error: error.message }))
        await refresh()
      } finally {
        this.sending = null
        this.reload()
      }
    }
  }
}
