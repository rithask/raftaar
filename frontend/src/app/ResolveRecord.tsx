import { useState } from 'react'
import { Button, Field, Input } from '@/ui'
import { recordStore } from '@/lib/recordSync'
import type { WaitingRecord } from '../../public/record-store'

const editableFields = {
  title: 'Title', amount: 'Amount', cost: 'Cost', odometer: 'Odometer', spentOn: 'Expense date',
  servicedOn: 'Service date', notes: 'Notes', vendor: 'Vendor', workshop: 'Workshop',
}

export function ResolveRecord({ record, refresh }: { record: WaitingRecord; refresh: () => void }) {
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const fields = Object.entries(editableFields).filter(([key]) => Object.hasOwn(record.body, key))

  async function retry(values: FormData) {
    setSaving(true)
    const body: Record<string, unknown> = { ...record.body }
    for (const [key] of fields) {
      const value = String(values.get(key) ?? '').trim()
      body[key] = ['amount', 'cost', 'odometer'].includes(key) ? value ? Number(value) : null : value
    }
    try {
      const storage = await recordStore()
      const corrected = { ...record, body }
      await storage.storeRecord(corrected)
      const refusal = await storage.sendRecord(corrected)
      if (refusal) {
        await storage.storeRecord({ ...corrected, error: refusal })
        setMessage(refusal)
      } else {
        await storage.discardRecord(record.identifier)
        refresh()
      }
    } catch {
      setMessage('Could not reconnect. Your record is still on this device.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="mt-2">
      <summary className="cursor-pointer font-medium">Review and retry</summary>
      <form className="mt-2 space-y-2" onSubmit={event => {
        event.preventDefault()
        void retry(new FormData(event.currentTarget))
      }}>
        {fields.map(([key, label]) => (
          <Field key={key} label={label}>
            <Input name={key} defaultValue={String(Reflect.get(record.body, key) ?? '')}
              type={key.endsWith('On') ? 'date' : ['amount', 'cost', 'odometer'].includes(key) ? 'number' : 'text'} step="any" />
          </Field>
        ))}
        {message && <p role="alert">{message}</p>}
        <Button type="submit" busy={saving}>Retry save</Button>
      </form>
    </details>
  )
}
