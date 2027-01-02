export function Distribution({ labels, values, format }: {
  labels: string[]
  values: number[]
  format: (value: number) => string
}) {
  const maximum = Math.max(...values, 1)
  return (
    <div className="space-y-2">
      {labels.map((label, index) => (
        <div key={label} className="flex items-center gap-3 text-xs">
          <span className="w-16 text-caption">{label}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-500/10">
            <div className="h-full rounded-full bg-accent-strong motion-safe:transition-[width] duration-300 ease-out" style={{ width: values[index] / maximum * 100 + '%' }} />
          </div>
          <span className="num w-20 text-right">{format(values[index])}</span>
        </div>
      ))}
    </div>
  )
}
