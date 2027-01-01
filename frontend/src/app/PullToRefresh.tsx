import { useQueryClient } from '@tanstack/react-query'
import { ArrowClockwise } from '@phosphor-icons/react'
import { motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'

const threshold = 76

export function PullToRefresh() {
  const client = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const distance = useMotionValue(0)
  const position = useTransform(distance, [0, threshold], [-64, 18])
  const rotation = useTransform(distance, [0, threshold], [0, 240])
  useEffect(() => {
    let start: Touch | undefined
    function begin(event: TouchEvent) {
      start = undefined
      if (refreshing || window.scrollY > 0 || event.touches.length !== 1) return
      if (!(event.target instanceof Element) || event.target.closest('dialog, input, select, textarea, [data-own-swipe]')) return
      start = event.touches[0]
    }
    function move(event: TouchEvent) {
      if (!start) return
      const touch = event.touches[0]
      const vertical = touch.clientY - start.clientY
      if (event.touches.length > 1 || Math.abs(touch.clientX - start.clientX) > Math.abs(vertical) || vertical < 0 || window.scrollY > 0) {
        cancel()
        return
      }
      distance.set(Math.min(threshold, vertical * 0.65))
    }
    function cancel() {
      start = undefined
      distance.set(0)
    }
    function finish() {
      if (!start || distance.get() < threshold) return cancel()
      start = undefined
      setRefreshing(true)
      void client.refetchQueries({ type: 'active' }).finally(() => {
        cancel()
        setRefreshing(false)
      })
    }
    document.addEventListener('touchstart', begin, { passive: true })
    document.addEventListener('touchmove', move, { passive: true })
    document.addEventListener('touchend', finish)
    document.addEventListener('touchcancel', cancel)
    return () => {
      document.removeEventListener('touchstart', begin)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', finish)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [client, distance, refreshing])
  return (
    <motion.div style={{ y: position, rotate: rotation }} role="status" aria-label={refreshing ? 'Refreshing' : undefined}
      className="pointer-events-none fixed left-1/2 top-0 z-50 -ml-5 rounded-full bg-accent p-3 text-on-accent shadow-md">
      <ArrowClockwise className={refreshing ? 'animate-spin' : ''} />
    </motion.div>
  )
}
