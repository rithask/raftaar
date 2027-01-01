import { useDuplicateCheck } from '@/lib/useDuplicateCheck'
import { useRecordSubmission } from '@/lib/recordSync'
import { temporaryIdentifier } from '@/lib/recordPreview'
import { usePendingChanges } from '@/lib/pendingChanges'
import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { api } from '@/lib/api'
import { date, fromLocalInput, km, n1, num, time, toLocalInput } from '@/lib/format'
import { type Odometer, type OdometerReading } from '@/lib/types'
import { useSave } from '@/lib/useSave'
import { OdometerChart } from '@/features/vehicle/LazyCharts'
import { DateTimeInput, ErrorText, Field, FormScreen, Input, List, Section } from '@/ui'
import { refresh, useOdometerHistory } from '@/lib/queries'

export function OdometerForm({ open, onClose, vehicleId, current, odometer }: {
  open: boolean; onClose: () => void; vehicleId: number; current?: number | null; odometer?: Odometer
}) {
  const [when, setWhen] = useState(toLocalInput())
  const [value, setValue] = useState('')
  const submitRecord = useRecordSubmission()
  const save = useSave(() => submitRecord(vehicleId, 'odometer', { readAt: fromLocalInput(when), odometer: num(value) }), {
    previewRecord: () => {
      const reading = num(value)
      if (reading == null) return
      return { kind: 'reading', vehicleId, reading: { at: fromLocalInput(when), odometer: reading, source: 'MANUAL', id: temporaryIdentifier() } }
    },
    refresh: refresh.vehicleRecords, onDone: onClose, done: result => result.queued ? 'Reading queued' : 'Reading saved',
  })
  const duplicate = useDuplicateCheck(open ? (vehicleId) : undefined,
    { kind: 'reading', odometer: num(value) }, () => save.mutate(undefined))

  return (
    <FormScreen open={open} onClose={onClose} title="Odometer reading" onSave={duplicate.submit} saving={save.isPending}>
      <div className="space-y-4">
        <Field label="Reading (km)" hint={current ? `Last reading ${km(current)}` : undefined}><Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus /></Field>
        <Field label="When"><DateTimeInput value={when} onChange={setWhen} /></Field>
        {duplicate.warning}
        <ErrorText error={save.error} />
        <OdometerHistory vehicleId={vehicleId} odometer={odometer} />
      </div>
    </FormScreen>
  )
}

export const READING_FROM: Record<OdometerReading['source'], string> = {
  PURCHASE: 'Purchase', FUEL: 'Fill-up', SERVICE: 'Service', EXPENSE: 'Expense', MANUAL: 'By hand',
}

export const DAY = 86_400_000

/** Fill-ups and hand readings have a time; services, expenses and the purchase only a day. */
export const readAt = (reading: OdometerReading) => (reading.source === 'FUEL' || reading.source === 'MANUAL' ? `${date(reading.at)}, ${time(reading.at)}` : date(reading.at))

/**
 * Every reading the vehicle has, newest first, each with how far it went since the one before and how fast.
 * Only the ones entered here can be removed; the rest belong to their fill-up, service or expense.
 */
export function OdometerHistory({ vehicleId, odometer }: { vehicleId: number; odometer?: Odometer }) {
  const rows = useOdometerHistory(vehicleId)
  const remove = useSave((id: number) => api(`/odometer/${id}`, { method: 'DELETE' }), { refresh: refresh.vehicleRecords, pendingChanges: readingId => [`reading:${readingId}`], done: 'Reading removed' })
  const pendingChanges = usePendingChanges()
  const list = (rows.data ?? []).filter(reading => reading.source !== 'MANUAL' || !pendingChanges.has(`reading:${reading.id}`))
  if (!list.length) return null
  const chart = [...list].reverse().map((reading) => ({ t: new Date(reading.at).getTime(), km: reading.odometer }))
  const spansTime = chart.length >= 2 && chart[chart.length - 1].t - chart[0].t >= DAY
  const meta = [
    odometer?.kmPerDay != null ? `${n1(odometer.kmPerDay)} km a day` : null,
    odometer?.tripKmSince != null ? `≈ ${km(odometer.tripKmSince)} since the last reading` : null,
  ].filter(Boolean).join(' · ')
  return (
    <Section title="History" meta={meta || undefined} className="pt-2">
      {spansTime && (
        <OdometerChart readings={chart} />
      )}
      <List>
        {list.map((reading, i) => {
          const prev = list[i + 1]
          const gone = prev ? reading.odometer - prev.odometer : null
          const days = prev ? (new Date(reading.at).getTime() - new Date(prev.at).getTime()) / DAY : 0
          return (
            <div key={`${reading.source}${reading.id ?? ''}${reading.at}${i}`} className="flex items-center gap-3 py-2.5 pr-2 pl-4">
              <div className="min-w-0 flex-1">
                <div className="num font-medium">{km(reading.odometer)}</div>
                <div className="num truncate text-[13px] text-stone-500">{readAt(reading)} · {READING_FROM[reading.source]}</div>
              </div>
              {gone != null && (
                <div className="num shrink-0 text-right">
                  <div className={gone < 0 ? 'text-sm font-medium text-amber-600' : 'text-sm text-stone-700 dark:text-stone-300'}>
                    {gone < 0 ? `−${km(-gone)}` : `+${km(gone)}`}
                  </div>
                  {gone > 0 && days >= 1 && <div className="text-[13px] text-stone-500">{n1(gone / days)} km/day</div>}
                </div>
              )}
              {reading.id != null ? (
                <button type="button" aria-label="Remove reading" disabled={remove.isPending}
                  onClick={() => remove.mutate(reading.id!)}
                  className="shrink-0 rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-red-600 active:scale-90 disabled:opacity-50 dark:hover:bg-stone-800">
                  <Trash size={16} />
                </button>
              ) : <span className="w-8 shrink-0" />}
            </div>
          )
        })}
      </List>
    </Section>
  )
}
