import { GasPump, Plus, X } from '@phosphor-icons/react'
import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QUICK } from '@/features/vehicle/QuickAdd'
import type { GarageCard } from '@/lib/types'
import { BottomSheet } from '@/ui/BottomSheet'

const actions = [{ label: 'Add fuel', icon: <GasPump size={18} />, open: { kind: 'fuel' } }, ...QUICK]

export function GlobalQuickAdd({ vehicles }: { vehicles: GarageCard[] }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<number>()
  const navigate = useNavigate()
  const active = vehicles.filter(card => !card.vehicle.archived)
  const vehicle = active.find(card => card.vehicle.id === selected) ?? active.find(card => card.vehicle.isDefault) ?? active[0]
  if (!vehicle) return null

  function choose(kind: string) {
    setOpen(false)
    navigate(`/vehicles/${vehicle.vehicle.id}?open=new-${kind}:0`)
  }

  return (
    <>
      <button aria-label="Quick add" onClick={() => setOpen(true)}
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-20 rounded-full bg-accent p-3.5 text-on-accent shadow-lg sm:bottom-6 sm:right-6">
        <Plus size={22} weight="bold" />
      </button>
      <AnimatePresence>
        {open && (
          <BottomSheet label="Quick add" onClose={() => setOpen(false)}>
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Quick add</h2>
                <button aria-label="Close quick add" className="p-2" onClick={() => setOpen(false)}><X size={18} /></button>
              </div>
              <select aria-label="Vehicle" value={vehicle.vehicle.id} onChange={event => setSelected(Number(event.target.value))}
                className="w-full rounded-xl bg-stone-500/10 p-3 text-base">
                {active.map(card => <option key={card.vehicle.id} value={card.vehicle.id}>{card.vehicle.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                {actions.map(action => (
                  <button key={action.label} onClick={() => choose(action.open!.kind)}
                    className="flex flex-col gap-2 rounded-2xl bg-accent-soft p-4 text-left text-sm font-medium">
                    <span className="text-accent-strong">{action.icon}</span>{action.label}
                  </button>
                ))}
              </div>
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
    </>
  )
}
