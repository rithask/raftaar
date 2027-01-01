import { createContext, useContext, useLayoutEffect, useState } from 'react'

/** Owned by the signed-in layout. Nothing here survives sign-out. */
export const NavigationState = createContext<Map<string, unknown> | null>(null)

export function useRememberedState<Value>(key: string, fallback: Value, override?: Value) {
  const memory = useContext(NavigationState)
  const [value, setValue] = useState<Value>(() => override ?? (memory?.get(key) as Value | undefined) ?? fallback)
  useLayoutEffect(() => { memory?.set(key, value) }, [memory, key, value])
  return [value, setValue] as const
}

export function useScrollRestoration(pathname: string) {
  const [positions] = useState(() => new Map<string, number>())
  useLayoutEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [])

  useLayoutEffect(() => {
    const target = positions.get(pathname) ?? 0
    const observer = new ResizeObserver(restore)
    function stopRestoring() {
      observer.disconnect()
      window.removeEventListener('wheel', stopRestoring)
      window.removeEventListener('touchstart', stopRestoring)
      window.removeEventListener('keydown', stopRestoring)
      window.removeEventListener('pointerdown', stopRestoring)
    }
    function restore() {
      window.scrollTo({ top: target, behavior: 'instant' })
      if (Math.abs(window.scrollY - target) < 1) stopRestoring()
    }

    // A lazy page may still be shorter than the saved position until its rows arrive.
    if (target > 0) {
      observer.observe(document.body)
      window.addEventListener('wheel', stopRestoring, { passive: true })
      window.addEventListener('touchstart', stopRestoring, { passive: true })
      window.addEventListener('keydown', stopRestoring)
      window.addEventListener('pointerdown', stopRestoring)
    }
    restore()
    return () => {
      positions.set(pathname, window.scrollY)
      stopRestoring()
    }
  }, [pathname, positions])
}
