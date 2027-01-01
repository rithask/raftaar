import { Trash, X } from '@phosphor-icons/react'
import { motion, useIsPresent } from 'motion/react'
import type { ReactNode } from 'react'
import { BottomSheet } from './BottomSheet'
import { Button } from './Button'
import { cx } from './cx'
import { softSpring } from './motion'

/**
 * A form screen. On a phone it opens from the bottom: ✕ on the left, the title, and Save on the right,
 * where the keyboard can't cover it. On wider screens it's a centred dialog with the same bar.
 * The phone's back gesture closes it, and Enter in a field saves.
 */
export function FormScreen({
  open,
  onClose,
  title,
  children,
  onSave,
  saving,
  saveLabel = 'Save',
  onDelete,
  deleting,
  deleteLabel = 'Delete',
  saveAtBottom = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  onSave?: () => void
  saving?: boolean
  saveLabel?: string
  onDelete?: () => void
  deleting?: boolean
  deleteLabel?: string
  /** On phones, a full-width Save at the bottom, in reach of the thumb, instead of the one in the corner. */
  saveAtBottom?: boolean
}) {
  const isPresent = useIsPresent()
  if (!open) return null
  return (
    <BottomSheet label={title} onClose={onClose} form saving={saving && isPresent}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!saving) onSave?.()
        }}
        className="flex max-h-[88dvh] flex-col"
      >
        <header className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-stone-900/5 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-3 sm:pt-3 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2.5 text-stone-600 transition active:scale-90 active:bg-stone-200 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 dark:active:bg-stone-700"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <h2 className="truncate text-center text-base font-semibold">{title}</h2>
          {onSave ? (
            <Button type="submit" variant="primary" className={cx('!rounded-full !px-4 !py-2', saveAtBottom && 'max-sm:invisible')} busy={saving} tabIndex={saveAtBottom ? -1 : undefined}>
              {saveLabel}
            </Button>
          ) : (
            <span className="w-10" />
          )}
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-5">
          <motion.div className="mx-auto max-w-lg" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { ...softSpring, delay: 0.04 } }}>
            {children}
            {onDelete && (
              <div className="mt-8 border-t border-stone-900/5 pt-4 dark:border-white/10">
                <Button variant="danger" className="w-full" busy={deleting} onClick={onDelete}>
                  <Trash size={16} /> {deleteLabel}
                </Button>
              </div>
            )}
          </motion.div>
        </div>
        {onSave && saveAtBottom && (
          <div className="shrink-0 border-t border-stone-900/5 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden dark:border-white/10 dark:bg-stone-900">
            <Button type="submit" variant="primary" className="w-full !rounded-2xl !py-3.5 text-base" busy={saving}>{saveLabel}</Button>
          </div>
        )}
      </form>
    </BottomSheet>
  )
}
