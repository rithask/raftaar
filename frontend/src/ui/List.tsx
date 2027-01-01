import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { Children, type ReactNode } from 'react'
import { surface } from './Card'
import { cx } from './cx'
import { listItem, listParent, rowPress } from './motion'

/** Rows on one card with hairlines between them; the rows fade in one after another. */
export function List({ children, className, label, as }: { children: ReactNode; className?: string; label?: string; as?: 'nav' }) {
  const Box = as === 'nav' ? motion.nav : motion.div
  return (
    <Box variants={listParent} initial="hidden" animate="show" aria-label={label}
      className={cx('divide-y divide-stone-900/5 overflow-hidden rounded-2xl dark:divide-white/5', surface, className)}>
      <AnimatePresence>{Children.toArray(children)}</AnimatePresence>
    </Box>
  )
}

/** A row in a {@link List}: a button when it does something on tap, otherwise a plain row. */
export function ListRow({ onClick, children, className }: { onClick?: () => void; children: ReactNode; className?: string }) {
  const isPresent = useIsPresent()
  const reducedMotion = useReducedMotion()
  const movement = {
    layout: 'position' as const,
    inert: !isPresent,
    variants: listItem,
    initial: 'hidden',
    animate: 'show',
    exit: { opacity: 0, height: 0, paddingBlock: 0, transition: { duration: reducedMotion ? 0 : 0.16 } },
  }
  const layout = cx('flex w-full overflow-hidden items-center gap-3 px-4 py-3 text-left', className)
  if (!onClick) return <motion.div {...movement} className={layout}>{children}</motion.div>
  return <motion.button type="button" {...movement} onClick={onClick} className={cx(layout, rowPress)}>{children}</motion.button>
}

/** A row's text: the title, and the quieter line of details under it. */
export function RowText({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="truncate font-medium">{title}</div>
      {children != null && <RowMeta>{children}</RowMeta>}
    </div>
  )
}

/** The quieter line of details under a row's title. */
export function RowMeta({ children }: { children: ReactNode }) {
  return <div className="num mt-0.5 truncate text-[13px] text-stone-500">{children}</div>
}
