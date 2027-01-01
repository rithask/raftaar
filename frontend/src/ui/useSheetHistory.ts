import { useEffect, useId, useRef } from 'react'

const pendingBack = new Map<string, number>()

export function useSheetHistory(onClose: () => void) {
  const identifier = useId()
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  // Back gesture / back button closes the form instead of leaving the page: opening adds a history entry,
  // and closing any other way removes it again.
  useEffect(() => {
    const pending = pendingBack.get(identifier)
    if (pending !== undefined) {
      // Unmounted and mounted again at once (React does this in development): keep the entry we already have.
      clearTimeout(pending)
      pendingBack.delete(identifier)
    } else {
      window.history.pushState({ ...(window.history.state ?? {}), formScreen: identifier }, '')
    }
    const onPop = (event: PopStateEvent) => {
      if ((event.state as { formScreen?: string } | null)?.formScreen === identifier) return // still on our entry
      closeRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if ((window.history.state as { formScreen?: string } | null)?.formScreen !== identifier) return
      // Wait a moment: if this was only a remount, the effect above cancels it.
      pendingBack.set(
        identifier,
        window.setTimeout(() => {
          pendingBack.delete(identifier)
          if ((window.history.state as { formScreen?: string } | null)?.formScreen === identifier) window.history.back()
        }, 0),
      )
    }
  }, [identifier])
}
