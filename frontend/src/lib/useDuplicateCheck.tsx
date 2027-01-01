import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { vehiclePageQuery } from './queries'
import type { VehiclePageData } from './types'

type Candidate =
  | { kind: 'expense' | 'service'; day: string; title: string; amount: number | null }
  | { kind: 'fuel'; day: string; odometer: number | null }
  | { kind: 'reading'; odometer: number | null }

function matches(records: VehiclePageData, candidate: Candidate) {
  const normalize = (title: string) => title.trim().toLocaleLowerCase()
  switch (candidate.kind) {
    case 'expense':
      return records.expenses.some(expense => expense.spentOn === candidate.day &&
        normalize(expense.title) === normalize(candidate.title) && expense.amount === candidate.amount)
    case 'service':
      return records.services.some(({ record }) => record.servicedOn === candidate.day &&
        normalize(record.title) === normalize(candidate.title) && record.cost === candidate.amount)
    case 'fuel':
      return records.fuel.some(({ entry }) => entry.odometer === candidate.odometer &&
        Math.abs(Date.parse(entry.filledAt) - Date.parse(candidate.day)) < 86_400_000)
    case 'reading':
      return candidate.odometer != null && candidate.odometer === records.summary.odometer.known
  }
}

export function useDuplicateCheck(vehicleId: number | undefined, candidate: Candidate, save: () => void) {
  const records = useQuery({ ...vehiclePageQuery(vehicleId ?? 0), enabled: !!vehicleId })
  const [reviewing, setReviewing] = useState('')
  const fingerprint = JSON.stringify([vehicleId, candidate])
  const duplicate = records.data && matches(records.data, candidate)
  const reviewingMatch = duplicate && reviewing === fingerprint

  function submit() {
    if (duplicate && !reviewingMatch) setReviewing(fingerprint)
    else save()
  }

  const warning = duplicate && (
    <p role="alert" className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
      A similar record already exists. {reviewingMatch ? 'Save again to confirm this is a separate entry.' : 'Check the details before saving.'}
    </p>
  )
  return { submit, warning }
}
