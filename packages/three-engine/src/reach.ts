import { clamp } from './math'
import type { ReachInfo } from './gestureBus'

/** The hand rests this far in front of the surface it is pointing at. */
export const REACH_STANDOFF = 0.25
/** Closest the hand may be drawn to the camera. */
export const REACH_MIN = 1
/** How quickly the hand glides to its new depth (higher is snappier). */
export const REACH_RATE = 10

/** The distance the hand should be drawn at: just in front of what it points at, otherwise its natural size-based depth. */
export function reachTarget(reach: ReachInfo | null, sizeDistance: number, maxDistance: number): number {
  if (!reach || !Number.isFinite(reach.distance)) return sizeDistance
  return clamp(reach.distance - REACH_STANDOFF, REACH_MIN, maxDistance)
}

/** Exponential approach to a target, independent of the frame rate. Never overshoots. */
export function smoothToward(current: number, target: number, dt: number, rate: number = REACH_RATE): number {
  if (!Number.isFinite(current)) return target
  if (!(dt > 0)) return current
  const k = 1 - Math.exp(-rate * Math.min(dt, 0.1)) // a long stall does not make it jump
  const next = current + (target - current) * k
  return Math.abs(target - next) < 1e-3 ? target : next
}