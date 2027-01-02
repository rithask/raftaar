import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Spinner } from './Button'
import { easeOut } from './motion'
import { useSheetDrag } from './useSheetDrag'
import { useSheetHistory } from './useSheetHistory'

interface BottomSheetProperties {
  label: string
  expanded?: boolean
  form?: boolean
  saving?: boolean
  children: ReactNode
  onClose: () => void
}

/** Keep the native focus trap until both the sheet and its backdrop finish leaving. */
export function BottomSheet({ label, form, expanded, saving, children, onClose }: BottomSheetProperties) {
  useSheetHistory(onClose)
  const dialog = useRef<HTMLDialogElement>(null)
  const isPresent = useIsPresent()
  const reducedMotion = useReducedMotion()
  const drag = useSheetDrag(onClose, !!reducedMotion)
  const compact = window.matchMedia('(max-width: 639px)').matches
  const hiddenPanel = compact ? { y: '100%', opacity: 1 } : { y: '32px', opacity: 0 }

  useLayoutEffect(() => {
    const element = dialog.current!
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return createPortal(
    <dialog
      ref={dialog}
      data-own-swipe
      aria-label={label}
      onCancel={event => {
        event.preventDefault()
        if (!saving) onClose()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip bg-transparent p-0 text-inherit backdrop:bg-transparent open:grid open:items-end open:justify-items-center sm:open:items-center"
    >
      <motion.div
        aria-hidden
        className="absolute inset-0 backdrop-blur-[6px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: saving ? 0 : 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}
        onClick={saving ? undefined : onClose}
      >
        <motion.div className="size-full bg-stone-950/30 dark:bg-black/45" style={{ opacity: drag.backdropOpacity }} />
      </motion.div>
      <motion.div
        inert={!isPresent || saving}
        initial={reducedMotion ? false : hiddenPanel}
        animate={saving ? hiddenPanel : { y: compact ? '0%' : '0px', opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        exit={{ ...hiddenPanel, transition: { duration: reducedMotion ? 0 : 0.2, ease: easeOut } }}
        className={`relative w-full ${expanded ? 'text-sm' : form ? 'max-w-lg' : 'max-w-xl text-sm'}`}
      >
        <motion.div onFocusCapture={drag.expand} style={{ y: expanded ? 0 : drag.offset }} className={expanded ? "h-dvh overflow-hidden" : "max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-stone-900"}>
          <div hidden={expanded} aria-hidden className="sticky top-0 z-10 grid h-7 touch-none select-none place-items-center bg-white sm:hidden dark:bg-stone-900" {...drag.handlers}>
            <span className="h-1 w-10 rounded-full bg-stone-300 dark:bg-stone-600" />
          </div>
          {children}
        </motion.div>
      </motion.div>
      {saving && (
        <div role="status" className="absolute bottom-24 flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm text-on-accent shadow-lg">
          <Spinner /> Saving…
        </div>
      )}
    </dialog>,
    document.body,
  )
}
