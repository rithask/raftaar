import { prefersReducedMotion } from './motion'

/** Touch feedback is optional. Browsers may decline vibration even after a gesture. */
export function vibrateOnAction() {
  if (prefersReducedMotion() || !window.matchMedia('(pointer: coarse)').matches) return
  navigator.vibrate?.(12)
}
