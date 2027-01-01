import { useMemo } from 'react'

interface ProfileProperties {
  offsets: number[]
  values: number[]
  progress: number
  label: string
  unit: string
}

export function RouteProfile({ offsets, values, progress, label, unit }: ProfileProperties) {
  const path = useMemo(() => {
    const minimum = values.reduce((lowest, value) => Math.min(lowest, value), Infinity)
    const maximum = values.reduce((highest, value) => Math.max(highest, value), -Infinity)
    const length = offsets[offsets.length - 1]
    return values.map((value, index) =>
      `${offsets[index] / length * 100},${29 - (value - minimum) / (maximum - minimum || 1) * 26}`).join(' ')
  }, [offsets, values])
  let lower = 0
  let upper = offsets.length - 1
  const target = progress * offsets[upper]
  while (upper - lower > 1) {
    const middle = Math.floor((lower + upper) / 2)
    if (offsets[middle] <= target) lower = middle
    else upper = middle
  }
  const fraction = (target - offsets[lower]) / (offsets[upper] - offsets[lower] || 1)
  const current = values[lower] + fraction * (values[upper] - values[lower])
  return (
    <div className="flex items-center gap-3 text-xs font-medium">
      <span className="num w-28">{label} {Math.round(current)} {unit}</span>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-label={label} role="img" className="h-8 min-w-0 flex-1">
        <polyline points={path} fill="none" stroke="#2563eb" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d={`M${progress * 100} 0v32`} stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}
