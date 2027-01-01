import { useSyncExternalStore } from 'react'

interface Measurement {
  label: string
  milliseconds: number
  time: number
}

let measurements: Measurement[] = []
const listeners = new Set<() => void>()

function record(label: string, duration: number) {
  measurements = [{ label, milliseconds: Math.round(duration), time: Date.now() }, ...measurements].slice(0, 30)
  listeners.forEach(listener => listener())
}

export function observePerformance() {
  if (typeof PerformanceObserver === 'undefined') return
  const observer = new PerformanceObserver(entries => {
    for (const entry of entries.getEntries()) {
      if (entry.entryType === 'resource') {
        if (entry.duration < 750) continue
        const resource = new URL(entry.name)
        if (resource.origin === location.origin && resource.pathname.startsWith('/api/')) {
          // Keep only the resource family. Queries and record identifiers may contain private information.
          record('API · ' + resource.pathname.split('/')[2], entry.duration)
        }
      } else if (entry.duration >= 80) {
        record(entry.entryType === 'long-animation-frame' ? 'Slow frame' : 'Long task', entry.duration)
      }
    }
  })
  const supported = PerformanceObserver.supportedEntryTypes
  const frames = supported.includes('long-animation-frame') ? 'long-animation-frame' : 'longtask'
  observer.observe({ entryTypes: ['resource', frames].filter(type => supported.includes(type)) })
}

export function clearMeasurements() {
  measurements = []
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useMeasurements() {
  return useSyncExternalStore(subscribe, () => measurements)
}
