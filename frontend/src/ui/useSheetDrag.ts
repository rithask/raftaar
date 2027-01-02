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
  const restingOffset = useRef(0)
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
    const travel = offset.get() - restingOffset.current
    const middle = Math.max(0, (event.currentTarget.parentElement?.clientHeight ?? 0) - innerHeight * 0.56)
    const released = event.type === 'pointerup'
    if (released && shouldDismiss(travel, velocity) && (restingOffset.current > 0 || middle < 70 || travel > middle + 55 || velocity > 1250)) {
      vibrateOnAction()
      onClose()
      return
    }
    if (released && middle >= 70 && Math.abs(travel) > 35) restingOffset.current = travel > 0 ? middle : 0
    if (reducedMotion) offset.set(restingOffset.current)
    else animate(offset, restingOffset.current, { type: 'spring', stiffness: 480, damping: 40 })
  }

  return { expand: () => { restingOffset.current = 0; offset.jump(0) }, offset, backdropOpacity, handlers: { onPointerDown: start, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish } }
}
