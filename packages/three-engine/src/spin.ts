import { Quaternion } from 'three'
import type { Quat, Vec3 } from './types'

export interface RotationSample {
  /** Milliseconds, on the gesture engine's clock. */
  t: number
  /** The object's orientation in world space. */
  q: Quat
}

export interface ActiveSpin {
  /** World-space axis (unit length). */
  axis: Vec3
  /** Radians per second. */
  speed: number
  /** Seconds since the spin began. */
  elapsed: number
}

export interface SpinConfig {
  /** Movement during the last part of the hold is the hand letting go, not a flick, so it is ignored. */
  lagMs: number
  /** How much of the hold before that is used to measure speed. */
  windowMs: number
  /** Minimum time covered by the measurement. */
  minSpanMs: number
  minSpeed: number
  maxSpeed: number
  decayPerSecond: number
  stopBelow: number
  maxSeconds: number
}

export const SPIN_CONFIG: SpinConfig = {
  lagMs: 60,
  windowMs: 140,
  minSpanMs: 30,
  minSpeed: 1.5,
  maxSpeed: 12,
  decayPerSecond: 2.2,
  stopBelow: 0.08,
  maxSeconds: 5,
}

const first = new Quaternion()
const last = new Quaternion()

/** The spin to continue with after a release, or null if the object was not being flicked. */
export function estimateSpin(samples: readonly RotationSample[], releaseT: number, cfg: SpinConfig = SPIN_CONFIG): ActiveSpin | null {
  const to = releaseT - cfg.lagMs
  const from = to - cfg.windowMs
  let a: RotationSample | undefined
  let b: RotationSample | undefined
  for (const s of samples) {
    if (s.t < from || s.t > to) continue
    a ??= s
    b = s
  }
  if (!a || !b) return null
  const span = b.t - a.t
  if (span < cfg.minSpanMs) return null

  first.set(a.q[0], a.q[1], a.q[2], a.q[3]).invert()
  last.set(b.q[0], b.q[1], b.q[2], b.q[3])
  const d = last.multiply(first) // the turn from the first sample to the last, in world space
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w)

  const s = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z)
  const angle = 2 * Math.atan2(s, d.w)
  if (s < 1e-6 || !(angle > 1e-4)) return null
  const speed = angle / (span / 1000)
  if (!Number.isFinite(speed) || speed < cfg.minSpeed) return null
  return { axis: [d.x / s, d.y / s, d.z / s], speed: Math.min(speed, cfg.maxSpeed), elapsed: 0 }
}

/** One step of friction. `angle` is how far to turn the object this step; `spin` is null when it has stopped. */
export function stepSpin(spin: ActiveSpin, dt: number, cfg: SpinConfig = SPIN_CONFIG): { spin: ActiveSpin | null; angle: number } {
  const step = Math.min(Math.max(dt, 0), 0.1) // a stalled frame must not throw the object around
  const angle = spin.speed * step
  const speed = spin.speed * Math.exp(-cfg.decayPerSecond * step)
  const elapsed = spin.elapsed + step
  if (speed < cfg.stopBelow || elapsed >= cfg.maxSeconds) return { spin: null, angle }
  return { spin: { axis: spin.axis, speed, elapsed }, angle }
}

/** True when two unit quaternions are the same rotation (q and -q are). */
export function sameRotation(a: Quat, b: Quat): boolean {
  return Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) >= 1 - 1e-9
}