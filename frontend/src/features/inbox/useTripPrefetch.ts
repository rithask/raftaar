import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { loadTripMap, tripPointsQuery } from './TripSheet'

export function useTripPrefetch() {
  const queryClient = useQueryClient()
  const timer = useRef<number | undefined>(undefined)
  function cancel() {
    window.clearTimeout(timer.current)
  }
  useEffect(() => cancel, [])

  function prepare(tripIdentifier: number) {
    cancel()
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (!navigator.onLine || connection?.saveData || connection?.effectiveType?.includes('2g')) return
    void loadTripMap().catch(() => undefined)
    void queryClient.prefetchQuery(tripPointsQuery(tripIdentifier))
  }

  function schedule(tripIdentifier: number) {
    cancel()
    timer.current = window.setTimeout(() => prepare(tripIdentifier), 180)
  }

  return { prepare, schedule, cancel }
}
