import type { Trip } from '@/lib/types'

export interface Journey extends Trip {
  earlier?: Trip
  mergeCandidate?: Trip
}

export function tripTimeline(trips: Trip[]): Journey[] {
  const timeline: Journey[] = []
  const linked = new Set(trips.flatMap(trip => trip.previousLegId ? [trip.previousLegId] : []))
  for (const [index, trip] of trips.entries()) {
    if (linked.has(trip.id)) continue
    const earlier = trips[index + 1]
    if (earlier && trip.previousLegId === earlier.id) {
      timeline.push({
        ...trip, earlier, startedAt: earlier.startedAt, startPlace: earlier.startPlace,
        startLat: earlier.startLat, startLon: earlier.startLon, distanceM: earlier.distanceM + trip.distanceM,
      })
      continue
    }
    const pause = earlier && Date.parse(trip.startedAt) - Date.parse(earlier.endedAt)
    const canMerge = earlier && !earlier.previousLegId && !trip.previousLegId && pause >= 0 && pause <= 30 * 60_000
    timeline.push({ ...trip, mergeCandidate: canMerge ? earlier : undefined })
  }
  return timeline
}
