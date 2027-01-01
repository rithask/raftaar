import { useState } from 'react'
import { api } from '@/lib/api'
import { refresh } from '@/lib/queries'
import type { Trip } from '@/lib/types'
import { useSave } from '@/lib/useSave'
import { Button, ErrorText } from '@/ui'

export function TripCategory({ trip }: { trip: Trip }) {
  const [name, setName] = useState(trip.category ?? '')
  const [savedName, setSavedName] = useState(name)
  const save = useSave((category: string) =>
    api(`/trips/${trip.id}/category`, { method: 'PUT', body: { name: category } }).then(() => category), {
    refresh: refresh.inbox, done: 'Trip category saved', onDone: setSavedName,
  })
  return (
    <div className="space-y-2 border-t border-stone-500/15 pt-3">
      <div className="flex items-center gap-2">
        <input aria-label="Trip category" className="min-w-0 flex-1 rounded-xl bg-stone-500/10 px-3 py-2.5 text-base"
          maxLength={48} placeholder="Custom category" value={name} onChange={event => setName(event.target.value)} />
        <Button disabled={name.trim() === savedName} busy={save.isPending} onClick={() => save.mutate(name.trim())}>Save</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {['Personal', 'Work', 'Commute'].map(category => (
          <button key={category} aria-pressed={category === name} onClick={() => setName(category)}
            className="rounded-full bg-stone-500/10 px-3 py-1.5 text-xs font-medium aria-pressed:bg-accent aria-pressed:text-on-accent">
            {category}
          </button>
        ))}
      </div>
      <ErrorText error={save.error} />
    </div>
  )
}
