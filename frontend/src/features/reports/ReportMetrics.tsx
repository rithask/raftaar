import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { km, money, money2 } from '@/lib/format'
import { Card } from '@/ui'

function Metric({ label, value, format }: { label: string; value: number; format: (amount: number) => string }) {
  const element = useRef<HTMLParagraphElement>(null)
  const previous = useRef(value)
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    const animation = animate(previous.current, value, {
      duration: reducedMotion ? 0 : 0.32, ease: 'easeOut',
      onUpdate(current) {
        previous.current = current
        if (element.current) element.current.textContent = format(current)
      },
    })
    return () => animation.stop()
  }, [value, format, reducedMotion])
  return (
    <Card padded>
      <p className="text-xs text-caption">{label}</p>
      <p ref={element} className="num mt-1 break-words text-lg font-semibold">{format(value)}</p>
    </Card>
  )
}

const count = (value: number) => Math.round(value).toLocaleString()

export function ReportMetrics({ spending, distance, trips, months }: {
  spending: number; distance: number; trips: number; months: number
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Metric label="Spending" value={spending} format={money} />
      <Metric label="Distance" value={distance} format={km} />
      <Metric label="Trips" value={trips} format={count} />
      <Metric label="Next 12 months" value={spending * 12 / months} format={money} />
      {distance > 0 && <p className="col-span-full text-sm text-caption">
        {money2(spending / distance)} per tracked kilometre · fuel, service and expenses including logged insurance
      </p>}
    </div>
  )
}
