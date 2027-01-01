import { economyUnit, money, money2, n1 } from '@/lib/format'
import type { GarageCard } from '@/lib/types'

export function VehicleComparison({ vehicles }: { vehicles: GarageCard[] }) {
  const highestCost = Math.max(1, ...vehicles.map(vehicle => vehicle.spentThisMonth))
  return (
    <div className="space-y-4">
      {vehicles.map(vehicle => (
        <div key={vehicle.vehicle.id} className="space-y-1.5">
          <div className="flex justify-between gap-3 text-sm font-semibold">
            <span className="truncate">{vehicle.vehicle.name}</span>
            <span className="num">{money(vehicle.spentThisMonth)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-stone-500/10">
            <div className="h-full rounded-full bg-accent-strong" style={{ width: `${100 * vehicle.spentThisMonth / highestCost}%` }} />
          </div>
          <div className="num flex flex-wrap gap-x-4 text-xs text-stone-500">
            <span>{vehicle.costPerKm == null ? 'Cost per km pending' : money2(vehicle.costPerKm) + '/km'}</span>
            <span>{vehicle.averageEconomy == null ? 'Mileage pending' : n1(vehicle.averageEconomy) + ' ' + economyUnit(vehicle.unit)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
