import type { DocView, Expense, FuelEntry, Garage, OdometerReading, ReminderView, ServiceRow, Vehicle, VehiclePageData } from './types'

export type RecordPreview =
  | { kind: 'fuel'; entry: FuelEntry }
  | { kind: 'expense'; expense: Expense }
  | { kind: 'service'; service: ServiceRow }
  | { kind: 'vehicle'; vehicle: Vehicle }
  | { kind: 'reading'; vehicleId: number; reading: OdometerReading }
  | { kind: 'reminder'; reminder: ReminderView }
  | { kind: 'paper'; paper: DocView }

/** Negative identifiers exist only while saving. Never expose them to API calls. */
let nextTemporaryIdentifier = -1
export function temporaryIdentifier() {
  return nextTemporaryIdentifier--
}

function replaceOrPrepend<Item>(items: Item[], item: Item, identifier: (item: Item) => number | null) {
  const position = items.findIndex(existing => identifier(existing) === identifier(item))
  if (position === -1) return [item, ...items]
  return items.map((existing, index) => index === position ? item : existing)
}

export function previewPapers(papers: DocView[], change: RecordPreview) {
  return change.kind === 'paper' ? replaceOrPrepend(papers, change.paper, paper => paper.document.id) : papers
}

export function previewGarage(garage: Garage, change: RecordPreview): Garage {
  if (change.kind !== 'vehicle' && change.kind !== 'fuel') return garage
  const vehicles = garage.vehicles.map(card => {
    if (change.kind === 'vehicle' && card.vehicle.id === change.vehicle.id) return { ...card, vehicle: change.vehicle }
    if (change.kind === 'fuel' && card.vehicle.id === change.entry.vehicleId &&
        (!card.lastFill || card.lastFill.id === change.entry.id || change.entry.filledAt > card.lastFill.filledAt)) {
      return { ...card, lastFill: change.entry }
    }
    return card
  })
  return { ...garage, vehicles }
}

/** Only project user input. The server remains responsible for costs, mileage and due dates. */
export function previewVehicle(page: VehiclePageData, change: RecordPreview): VehiclePageData {
  const { summary } = page
  const vehicleId = summary.vehicle.id
  switch (change.kind) {
    case 'vehicle':
      if (change.vehicle.id !== vehicleId) return page
      return { ...page, summary: { ...summary, vehicle: change.vehicle } }
    case 'expense':
      if (change.expense.vehicleId !== vehicleId) return page
      return { ...page, expenses: replaceOrPrepend(page.expenses, change.expense, expense => expense.id) }
    case 'service':
      if (change.service.record.vehicleId !== vehicleId) return page
      return { ...page, services: replaceOrPrepend(page.services, change.service, service => service.record.id) }
    case 'fuel': {
      if (change.entry.vehicleId !== vehicleId) return page
      const row = { entry: change.entry, kmPerUnit: null, distance: null, publishedPrice: null }
      const fuel = replaceOrPrepend(page.fuel, row, fill => fill.entry.id)
      return { ...page, fuel, fuelCount: page.fuelCount + Number(change.entry.id < 0) }
    }
    case 'reading':
      if (change.vehicleId !== vehicleId || (summary.odometer.knownAt && change.reading.at < summary.odometer.knownAt)) return page
      return { ...page, summary: { ...summary, odometer: { ...summary.odometer, known: change.reading.odometer, estimated: null } } }
    case 'reminder':
      if (change.reminder.reminder.vehicleId !== vehicleId) return page
      return { ...page, reminders: replaceOrPrepend(page.reminders, change.reminder, item => item.reminder.id) }
    case 'paper':
      if (change.paper.document.vehicleId !== vehicleId) return page
      return { ...page, summary: { ...summary, documents: previewPapers(summary.documents, change) } }
  }
}
