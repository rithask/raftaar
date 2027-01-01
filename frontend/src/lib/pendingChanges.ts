import { useMutationState } from '@tanstack/react-query'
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
