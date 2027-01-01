import { vibrateOnAction } from './haptics'
import { animate, useMotionValue, useTransform } from 'motion/react'
import { useRef, type PointerEvent } from 'react'

const dismissDistance = 100
const flickSpeed = 650

export function shouldDismiss(distance: number, velocity: number) {
  return distance >= dismissDistance || (distance >= 28 && velocity > flickSpeed)
}

/** Only the handle owns vertical drag. Maps, pickers and scrollable forms keep their native gestures. */
export function useSheetDrag(onClose: () => void, reducedMotion: boolean) {
  const offset = useMotionValue(0)
  const backdropOpacity = useTransform(offset, [0, 360], [1, 0.25])
  const gesture = useRef({ start: 0, last: 0, time: 0, velocity: 0 })

  function start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    offset.stop()
    gesture.current = { start: event.clientY - offset.get(), last: event.clientY, time: event.timeStamp, velocity: 0 }
  }

  function move(event: PointerEvent) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const current = gesture.current
    offset.set(Math.max(0, event.clientY - current.start))
    const elapsed = event.timeStamp - current.time
    if (elapsed > 0) {
      current.velocity = (event.clientY - current.last) * 1000 / elapsed
      current.last = event.clientY
      current.time = event.timeStamp
    }
  }

  function finish(event: PointerEvent) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const current = gesture.current
    const velocity = event.timeStamp - current.time < 100 ? current.velocity : 0
    if (event.type === 'pointerup' && shouldDismiss(offset.get(), velocity)) {
      vibrateOnAction()
      onClose()
    }
    else if (reducedMotion) offset.set(0)
    else animate(offset, 0, { type: 'spring', stiffness: 480, damping: 40 })
  }

  return { offset, backdropOpacity, handlers: { onPointerDown: start, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish } }
}
