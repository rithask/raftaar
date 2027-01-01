import { useQueryClient } from '@tanstack/react-query'
import { keys } from './queries'
import type { RecordKind, WaitingRecord } from '../../public/record-store'

type RecordStore = typeof import('../../public/record-store')
export function recordStore(): Promise<RecordStore> {
  const path = '/record-store.js'
  return import(/* @vite-ignore */ path)
}

export const recordsChanged = 'raftaar:records-changed'

async function registerSync() {
  const registration = await navigator.serviceWorker?.getRegistration()
  const background = registration as (ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } }) | undefined
  await background?.sync?.register('vehicle-records')
}

export function useRecordSubmission() {
  const client = useQueryClient()
  return async (vehicleId: number, kind: RecordKind, body: object) => {
    const username = client.getQueryData<{ username: string }>(keys.me)?.username
    if (!username) throw new Error('Sign in to save records.')
    const storage = await recordStore()
    const record: WaitingRecord = { vehicleId, username, body, kind, created: Date.now(), identifier: crypto.randomUUID() }
    let refusal
    try {
      refusal = await storage.sendRecord(record)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      await storage.storeRecord(record)
      window.dispatchEvent(new Event(recordsChanged))
      void registerSync().catch(() => undefined)
      return { queued: true }
    }
    if (refusal) throw new Error(refusal)
    return { queued: false }
  }
}
