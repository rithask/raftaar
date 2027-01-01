import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { refresh } from '@/lib/queries'
import { useSave } from '@/lib/useSave'
import { Button, ErrorText } from '@/ui'
import type { Journey } from './tripTimeline'

export function JourneyActions({ journey, close }: { journey: Journey; close: () => void }) {
  const candidate = journey.mergeCandidate
  const path = `/trips/${journey.id}/previous-leg`
  const change = useSave(() => candidate ? api(`${path}/${candidate.id}`, { method: 'PUT' }) : api(path, { method: 'DELETE' }), {
    refresh: refresh.inbox, onDone: close, done: candidate ? 'Trips merged' : 'Trips separated',
  })
  if (!candidate && !journey.previousLegId) return null
  return (
    <div className="space-y-2 rounded-2xl bg-stone-500/10 p-3">
      <p className="text-sm">{candidate ? `Previous trip · ${dateTime(candidate.startedAt)}` : 'Two trips linked. Original records are retained.'}</p>
      <Button busy={change.isPending} onClick={() => change.mutate(undefined)}>
        {candidate ? 'Merge with previous trip' : 'Separate trips'}
      </Button>
      <ErrorText error={change.error} />
    </div>
  )
}
