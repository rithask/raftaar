import { clearMeasurements, useMeasurements } from '@/lib/performanceMonitor'
import { Card } from '@/ui'

export function PerformancePanel() {
  const measurements = useMeasurements()
  return (
    <Card padded className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">This session</h3>
        <button className="text-sm text-accent-strong" onClick={clearMeasurements}>Clear</button>
      </div>
      <p className="text-sm text-stone-500">API requests over 750 ms and frames or tasks over 80 ms where supported. Only the latest 30 measurements stay in this tab.</p>
      {!measurements.length && <p className="text-sm">No slow events recorded.</p>}
      {measurements.map((measurement, index) => (
        <div key={index} className="num flex gap-3 border-t border-stone-500/10 pt-3 text-sm">
          <span className="text-stone-500">{new Date(measurement.time).toLocaleTimeString()}</span>
          <span className="flex-1">{measurement.label}</span>
          <strong>{measurement.milliseconds} ms</strong>
        </div>
      ))}
    </Card>
  )
}
