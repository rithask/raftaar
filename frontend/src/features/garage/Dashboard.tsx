import { DotsSixVertical, ArrowDown, ArrowUp, SlidersHorizontal } from '@phosphor-icons/react'
import { motion, Reorder } from 'motion/react'
import { useState } from 'react'
import { money } from '@/lib/format'
import type { GarageCard } from '@/lib/types'
import { Card, Section } from '@/ui'
import { VehicleComparison } from './VehicleComparison'

const titles = { spending: 'This month', attention: 'Coming up', comparison: 'Compare vehicles' }
type Widget = keyof typeof titles
const defaults: Widget[] = ['spending', 'attention', 'comparison']
const storageKey = 'raftaar.dashboard'

function readLayout(): Widget[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (Array.isArray(saved)) return [...new Set<Widget>(saved.filter(item => defaults.includes(item)))]
  } catch { /* A private browser may block local preferences. */ }
  return defaults
}

export function Dashboard({ vehicles }: { vehicles: GarageCard[] }) {
  const [order, setOrder] = useState(readLayout)
  const [editing, setEditing] = useState(false)
  const total = vehicles.reduce((sum, card) => sum + card.spentThisMonth, 0)
  const maintenance = vehicles.reduce((count, card) => count + card.attention.length, 0)
  const papers = vehicles.reduce((count, card) => count + card.papers.length, 0)

  function save(next: Widget[]) {
    setOrder(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Keep the session layout. */ }
  }

  function move(index: number, direction: number) {
    const next = [...order]
    const [widget] = next.splice(index, 1)
    next.splice(index + direction, 0, widget)
    save(next)
  }

  const widgets = {
    spending: <p className="num text-xl font-semibold tracking-tight">{money(total)}</p>,
    attention: <p className="text-sm font-medium">{maintenance} reminders · {papers} papers</p>,
    comparison: <VehicleComparison vehicles={vehicles} />,
  }

  return (
    <Section title="Dashboard" action={
      <button className="flex items-center gap-1.5 text-sm font-medium text-accent-strong" aria-expanded={editing}
        onClick={() => setEditing(!editing)}><SlidersHorizontal size={16} />{editing ? 'Done' : 'Customize'}</button>
    }>
      {editing && (
        <Card padded className="space-y-2">
          <Reorder.Group axis="y" values={[...order, ...defaults.filter(widget => !order.includes(widget))]} onReorder={next => save(next.filter(widget => order.includes(widget)))}>
          {[...order, ...defaults.filter(widget => !order.includes(widget))].map((widget, index) => (
            <Reorder.Item value={widget} key={widget} dragListener={order.includes(widget)}
              whileDrag={{ scale: 1.015 }} className="relative flex min-h-11 items-center gap-2 rounded-xl bg-panel">
              {order.includes(widget) && <DotsSixVertical className="touch-none cursor-grab text-caption" size={20} />}
              <label className="flex flex-1 items-center gap-3 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-blue-600" checked={order.includes(widget)}
                  onChange={event => save(event.target.checked ? [...order, widget] : order.filter(item => item !== widget))} />
                {titles[widget]}
              </label>
              {order.includes(widget) && <>
                <button className="p-2 disabled:opacity-25" aria-label={`Move ${titles[widget]} up`} disabled={!index} onClick={() => move(index, -1)}><ArrowUp /></button>
                <button className="p-2 disabled:opacity-25" aria-label={`Move ${titles[widget]} down`} disabled={index === order.length - 1} onClick={() => move(index, 1)}><ArrowDown /></button>
              </>}
            </Reorder.Item>
          ))}
          </Reorder.Group>
          <button className="text-sm text-accent-strong" onClick={() => save(defaults)}>Reset layout</button>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3">
        {order.map(widget => (
          <motion.div key={widget} layout="position" className={widget === 'comparison' || order.length === 1 ? 'col-span-2' : 'min-w-0'}>
            <Card padded className="flex h-full flex-col justify-between gap-2">
              <h3 className="text-xs font-medium text-stone-500">{titles[widget]}{widget === 'comparison' && ' · monthly spend'}</h3>
              {widgets[widget]}
            </Card>
          </motion.div>
        ))}
      </div>
    </Section>
  )
}
