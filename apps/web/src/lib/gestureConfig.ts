import type { Settings } from '@aether/core'
import type { GestureConfig } from '@aether/gestures'

export function gestureConfigFrom(g: Settings['gesture']): Partial<GestureConfig> {
  return {
    sensitivity: g.sensitivity,
    dominantHand: g.dominantHand,
    pinchEnter: g.pinchEnter,
    pinchExit: g.pinchExit,
    grabHoldMs: g.grabHoldMs,
  }
}