import { motion, useMotionValue, useTransform } from 'motion/react'
import { useRef, type ReactNode } from 'react'

/** How far a row is swiped (in px of finger travel) before letting go does its action. */
const swipeThreshold = 90

/**
 * A row in a list that can be swiped left to do something (put it back, say), like a mail app: the action shows
 * behind it as it slides, and letting go far enough does it; short of that, it springs back. Its sideways swipes are
 * its own (a tab pager around it leaves them alone); up and down still scroll. A drag that ends on a link in the row
 * isn't taken as a tap on it. {@code enabled} false: a plain row.
 */
interface SwipeRowProperties {
  enabled?: boolean
  action: ReactNode
  onSwipe: () => void
  rightSwipe?: { label: string; perform: () => void }
  children: ReactNode
}

export function SwipeRow({ enabled = true, action, onSwipe, rightSwipe, children }: SwipeRowProperties) {
  const displacement = useMotionValue(0)
  const reveal = useTransform(displacement, [-swipeThreshold, -12, 0], [1, 0.4, 0])
  const rightReveal = useTransform(displacement, [0, swipeThreshold], [0, 1])
  const dragged = useRef(false)
  if (!enabled) return <>{children}</>
  return (
    <div className={rightSwipe ? 'relative overflow-hidden rounded-2xl shadow-sm' : 'relative overflow-hidden'} data-own-swipe>
      {rightSwipe && (
        <motion.div aria-hidden style={{ opacity: rightReveal }}
          className="absolute inset-0 flex items-center bg-accent px-4 text-sm font-semibold text-on-accent">
          {rightSwipe.label}
        </motion.div>
      )}
      <motion.div aria-hidden style={{ opacity: reveal }}
        className="absolute inset-0 flex items-center justify-end gap-1.5 bg-emerald-600 px-5 text-sm font-semibold text-white">
        {action}
      </motion.div>
      <motion.div
        className="relative bg-white dark:bg-stone-900"
        style={{ x: displacement, touchAction: 'pan-y' }}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.85, right: rightSwipe ? 0.85 : 0 }}
        dragSnapToOrigin
        onPointerDownCapture={() => { dragged.current = false }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={(_, gesture) => {
          if (gesture.offset.x < -swipeThreshold) onSwipe()
          if (gesture.offset.x > swipeThreshold) rightSwipe?.perform()
        }}
        onClickCapture={(event) => { if (event.detail && dragged.current) { event.preventDefault(); event.stopPropagation() } }}
      >
        {children}
      </motion.div>
    </div>
  )
}
