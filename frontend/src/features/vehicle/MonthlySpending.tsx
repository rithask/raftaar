import { useState } from 'react'
import { money } from '@/lib/format'
import type { Expense, Summary } from '@/lib/types'
import { Section } from '@/ui'
import { monthLabel } from '@/ui/chartHelpers'
import { MonthlyChart } from './LazyCharts'

export function MonthlySpending({ months, expenses }: { months: Summary['monthly']; expenses: Expense[] }) {
  const [range, setRange] = useState(12)
  const [selection, setSelection] = useState<string>()
  const shown = months.slice(-range)
  const index = shown.findIndex(item => item.month === selection)
  const selected = shown[index < 0 ? shown.length - 1 : index]
  if (!selected) return null
  const insurance = expenses.filter(expense => expense.category === 'INSURANCE' && expense.spentOn.startsWith(selected.month))
    .reduce((total, expense) => total + expense.amount, 0)
  const breakdown = [
    { label: 'Fuel', amount: selected.fuel },
    { label: 'Service', amount: selected.service },
    { label: 'Insurance', amount: insurance },
    { label: 'Other', amount: selected.other - insurance },
  ]
  return (
    <Section title="By month" action={
      <select aria-label="Spending range" className="rounded-lg bg-stone-500/10 px-2 py-1 text-sm" value={range}
        onChange={event => { setRange(Number(event.target.value)); setSelection(undefined) }}>
        {[3, 6, 12].map(count => <option key={count} value={count}>Last {count} months</option>)}
      </select>
    }>
      <div data-own-swipe className="space-y-3 rounded-2xl bg-white p-3 dark:bg-stone-900">
        <div className="flex justify-between text-sm font-semibold">
          <span>{monthLabel(selected.month, true)}</span>
          <span className="num">{money(selected.fuel + selected.other + selected.service)}</span>
        </div>
        <MonthlyChart months={shown} />
        {shown.length > 1 && (
          <input className="w-full accent-blue-600" type="range" min={0} max={shown.length - 1}
            aria-label="Explore monthly costs" aria-valuetext={monthLabel(selected.month, true)}
            value={index < 0 ? shown.length - 1 : index}
            onChange={event => setSelection(shown[event.currentTarget.valueAsNumber].month)} />
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {breakdown.map(item => (
            <div key={item.label}>
              <dt className="text-xs text-stone-500">{item.label}</dt>
              <dd className="num text-sm font-semibold">{money(item.amount)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  )
}
