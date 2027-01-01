import { useState } from 'react'
import { date, km, money } from '@/lib/format'
import { Card, cx } from '@/ui'
import type { Activity } from './ReportsPage'

export function ActivityCalendar({ activities }: { activities: Activity[] }) {
  const [selected, select] = useState(activities[activities.length - 1].day)
  const months = [...new Set(activities.map(activity => activity.day.slice(0, 7)))]
  const month = selected.slice(0, 7)
  const start = new Date(month + '-01')
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const available = new Set(activities.map(activity => activity.day))

  return (
    <Card padded className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Activity calendar</h2>
        <select className="rounded-lg bg-panel p-2 text-sm" aria-label="Calendar month" value={month}
          onChange={event => select(activities.find(activity => activity.day.startsWith(event.target.value))!.day)}>
          {months.map(value => <option key={value} value={value}>
            {new Date(value + '-01').toLocaleString('en', { month: 'long', timeZone: 'UTC' })}
          </option>)}
        </select>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(label => <span key={label} className="text-xs text-caption">{label}</span>)}
        {Array.from({ length: days }, (_, index) => {
          const day = month + '-' + String(index + 1).padStart(2, '0')
          return (
            <button key={day} style={{ gridColumnStart: index ? undefined : start.getUTCDay() + 1 }}
              aria-label={date(day)} disabled={!available.has(day)} aria-pressed={selected === day} onClick={() => select(day)}
              className={cx('h-10 rounded-xl transition active:scale-95 disabled:bg-transparent disabled:opacity-35',
                selected === day ? 'bg-accent text-on-accent' : 'bg-accent-soft text-accent-strong')}>
              {index + 1}
            </button>
          )
        })}
      </div>
      {activities.filter(activity => activity.day === selected).map((activity, index) => (
        <div key={index} className="flex gap-3 border-t border-divider pt-3 text-sm">
          <span className="text-caption">{activity.kind}</span>
          <span className="flex-1 truncate">{activity.title}</span>
          <span className="num">{activity.kind === 'Trip' ? km(activity.distance) : money(activity.amount)}</span>
        </div>
      ))}
    </Card>
  )
}
