import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { easeOut } from './motion'
import { useSheetHistory } from './useSheetHistory'

interface BottomSheetProperties {
  label: string
  form?: boolean
  children: ReactNode
  onClose: () => void
}

/** Keep the native focus trap until both the sheet and its backdrop finish leaving. */
export function BottomSheet({ label, form, children, onClose }: BottomSheetProperties) {
  useSheetHistory(onClose)
  const dialog = useRef<HTMLDialogElement>(null)
  const isPresent = useIsPresent()
  const reducedMotion = useReducedMotion()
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
        onClose()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip bg-transparent p-0 text-inherit backdrop:bg-transparent open:grid open:items-end open:justify-items-center sm:open:items-center"
    >
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-stone-950/30 backdrop-blur-[6px] dark:bg-black/45"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}
        onClick={onClose}
      />
      <motion.div
        inert={!isPresent}
        initial={reducedMotion ? false : hiddenPanel}
        animate={{ y: compact ? '0%' : '0px', opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        exit={{ ...hiddenPanel, transition: { duration: reducedMotion ? 0 : 0.2, ease: easeOut } }}
        className={`relative max-h-[94dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-stone-900 ${form ? 'max-w-lg' : 'max-w-xl text-sm'}`}
      >
        {children}
      </motion.div>
    </dialog>,
    document.body,
  )
}
