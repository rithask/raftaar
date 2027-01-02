import type { Position } from './TripMap'

interface RouteRequest {
  points: Position[]
  timestamps: number[]
  zoom: number
}

function distanceBetween(first: Position, second: Position) {
  const longitude = ((first[0] - second[0] + 540) % 360 - 180) * Math.cos(first[1] * Math.PI / 180)
  return Math.hypot(longitude, first[1] - second[1]) * 111195
}

function analyseRoute({ points, timestamps, zoom }: RouteRequest) {
  const tolerance = 78271 * Math.cos(points[0][1] * Math.PI / 180) / 2 ** zoom
  const stops: { position: Position; minutes: number }[] = []
  const coordinates = [points[0]]
  const features = []
  let stationaryStart = 0
  let segmentStart = 0
  let distance = 0
  for (let index = 1; index < points.length; index++) {
    const last = index === points.length - 1
    const gap = timestamps[index] - timestamps[index - 1]
    if (!(gap > 0 && gap <= 120000)) stationaryStart = index
    const moved = distanceBetween(points[stationaryStart], points[index]) > 40
    if (moved || last) {
      const duration = timestamps[moved ? index - 1 : index] - timestamps[stationaryStart]
      if (duration >= 180000) stops.push({ position: points[stationaryStart], minutes: Math.round(duration / 60000) })
      stationaryStart = index
    }
    distance += distanceBetween(points[index - 1], points[index])
    if (!last && distanceBetween(points[segmentStart], points[index]) < tolerance) continue
    const elapsed = timestamps[index] - timestamps[segmentStart]
    coordinates.push(points[index])
    if (elapsed > 0) {
      features.push({
        type: 'Feature', properties: { speed: distance * 3600 / elapsed },
        geometry: { type: 'LineString', coordinates: [points[segmentStart], points[index]] },
      })
    }
    segmentStart = index
    distance = 0
  }
  return { coordinates, stops, features }
}

let route: RouteRequest | undefined
self.onmessage = (event: MessageEvent<RouteRequest | number>) => {
  if (typeof event.data !== 'number') route = event.data
  else if (route) route.zoom = event.data
  if (route) self.postMessage(analyseRoute(route))
}
