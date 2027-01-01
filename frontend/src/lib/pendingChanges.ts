import { useMutationState } from '@tanstack/react-query'
import type { RecordPreview } from './recordPreview'
import { useMemo } from 'react'

export const optimisticMutationKey = ['optimistic-change'] as const

/** Pending rows are a view over server data. A failed operation removes only its own overlay.
 * No speculative data goes into the offline cache, even if several writes overlap.
 */
export function usePendingChanges() {
  const groups = useMutationState({
    filters: { mutationKey: optimisticMutationKey, status: 'pending' },
    select: mutation => mutation.state.context as string[] | undefined,
  })
  return useMemo(() => new Set(groups.flatMap(group => group ?? [])), [groups])
}

export const recordMutationKey = ['record-preview'] as const

export function useRecordPreview<Data>(data: Data | undefined, project: (data: Data, change: RecordPreview) => Data) {
  const previews = useMutationState({
    filters: { mutationKey: recordMutationKey, status: 'pending' },
    select: mutation => mutation.state.context as RecordPreview | undefined,
  })
  return useMemo(() => {
    if (!data) return data
    return previews.reduce<Data>((result, change) => change ? project(result, change) : result, data)
  }, [data, previews, project])
}
