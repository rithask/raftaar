import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { keys } from '@/lib/queries'
import type { Trip } from '@/lib/types'

interface TripMonth {
  items: Trip[]
  next: string | null
  totals: { tripCount: number; distanceMeters: number | null } | null
}

export function useTripHistory(vehicleId: number) {
  return useInfiniteQuery({
    queryKey: [...keys.vehiclePage(vehicleId), 'trip-history'],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const cursor = pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''
      return api<TripMonth>(`/vehicles/${vehicleId}/trip-history${cursor}`, { signal })
    },
    getNextPageParam: month => month.next,
  })
}
