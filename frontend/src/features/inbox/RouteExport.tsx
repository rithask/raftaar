import type { Position } from './TripMap'

interface RouteData {
  points: Position[]
  timestamps: number[]
  elevations: number[]
}

function trackXml({ points, timestamps, elevations }: RouteData) {
  const samples = points.map(([longitude, latitude], index) => {
    const elevation = Number.isFinite(elevations[index]) ? `<ele>${elevations[index]}</ele>` : ''
    const time = Number.isFinite(timestamps[index]) ? `<time>${new Date(timestamps[index]).toISOString()}</time>` : ''
    return `<trkpt lat="${latitude}" lon="${longitude}">${elevation}${time}</trkpt>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Raftaar" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${samples.join('')}</trkseg></trk></gpx>`
}

export function RouteExport({ route, identifier }: { route: RouteData; identifier: number }) {
  function download(format: 'gpx' | 'geojson') {
    const content = format === 'gpx' ? trackXml(route) : JSON.stringify({
      type: 'Feature', properties: { timestamps: route.timestamps, elevations: route.elevations },
      geometry: { type: 'LineString', coordinates: route.points },
    })
    const link = document.createElement('a')
    link.download = `trip-${identifier}.${format}`
    link.href = URL.createObjectURL(new Blob([content], { type: format === 'gpx' ? 'application/gpx+xml' : 'application/geo+json' }))
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return (
    <div className="flex items-center gap-4 border-t border-divider pt-3 text-xs">
      <span className="flex-1 text-caption">Export GPS track</span>
      <button className="py-2 font-semibold text-accent-strong" onClick={() => download('gpx')}>GPX</button>
      <button className="py-2 font-semibold text-accent-strong" onClick={() => download('geojson')}>GeoJSON</button>
    </div>
  )
}
