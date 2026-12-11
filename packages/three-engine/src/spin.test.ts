import { describe, expect, it } from 'vitest'
import { SPIN_CONFIG, estimateSpin, sameRotation, stepSpin, type RotationSample } from './spin'
import type { Quat, Vec3 } from './types'

const about = (axis: Vec3, angle: number): Quat => [
  axis[0] * Math.sin(angle / 2),
  axis[1] * Math.sin(angle / 2),
  axis[2] * Math.sin(angle / 2),
  Math.cos(angle / 2),
]
const Y: Vec3 = [0, 1, 0]

/** An object turning about Y at a steady speed, sampled every 33 ms. */
function steady(omega: number, from: number, to: number): RotationSample[] {
  const out: RotationSample[] = []
  for (let t = from; t <= to; t += 33) out.push({ t, q: about(Y, (omega * t) / 1000) })
  return out
}

describe('estimateSpin', () => {
  it('measures the speed and axis of a steady turn, ignoring the last moments before release', () => {
    const spin = estimateSpin(steady(6, 0, 400), 400)!
    expect(spin.speed).toBeCloseTo(6, 1)
    expect(spin.axis[1]).toBeCloseTo(1, 6)
    expect(Math.abs(spin.axis[0]) + Math.abs(spin.axis[2])).toBeCloseTo(0, 6)
    expect(spin.elapsed).toBe(0)
  })

  it('reports the direction of the turn', () => {
    const spin = estimateSpin(steady(-6, 0, 400), 400)!
    expect(spin.speed).toBeCloseTo(6, 1)
    expect(spin.axis[1]).toBeCloseTo(-1, 6)
  })

  it('gives nothing for a slow turn, a hand held still, or too little data', () => {
    expect(estimateSpin(steady(0.8, 0, 400), 400)).toBeNull()
    expect(estimateSpin(steady(0, 0, 400), 400)).toBeNull()
    expect(estimateSpin([], 400)).toBeNull()
    expect(estimateSpin([{ t: 300, q: about(Y, 1) }], 400)).toBeNull()
    expect(estimateSpin([{ t: 300, q: about(Y, 0) }, { t: 320, q: about(Y, 1) }], 400)).toBeNull() // under 30 ms apart
  })

  it('ignores movement made while letting go', () => {
    const still = steady(0, 0, 300)
    const lettingGo: RotationSample[] = [
      { t: 360, q: about(Y, 1.5) },
      { t: 390, q: about(Y, 3) },
    ]
    expect(estimateSpin([...still, ...lettingGo], 400)).toBeNull()
  })

  it('ignores old movement from before the window', () => {
    const early = steady(8, 0, 100)
    const later = steady(0, 133, 400).map((s) => ({ ...s, q: about(Y, 1) }))
    expect(estimateSpin([...early, ...later], 400)).toBeNull()
  })

  it('limits the speed, so a fast flick cannot run away', () => {
    expect(estimateSpin(steady(20, 0, 400), 400)!.speed).toBe(SPIN_CONFIG.maxSpeed)
  })

  it('treats q and -q as the same orientation', () => {
    const samples = steady(6, 0, 400).map((s, i): RotationSample => (i % 2 ? { ...s, q: [-s.q[0], -s.q[1], -s.q[2], -s.q[3]] } : s))
    expect(estimateSpin(samples, 400)!.speed).toBeCloseTo(6, 1)
  })
})

describe('stepSpin', () => {
  const spin = { axis: Y, speed: 6, elapsed: 0 }

  it('turns by speed × time and loses speed to friction', () => {
    const r = stepSpin(spin, 0.05)
    expect(r.angle).toBeCloseTo(0.3, 9)
    expect(r.spin!.speed).toBeCloseTo(6 * Math.exp(-SPIN_CONFIG.decayPerSecond * 0.05), 9)
    expect(r.spin!.elapsed).toBeCloseTo(0.05, 9)
    expect(r.spin!.axis).toBe(Y)
  })

  it('stops when it has slowed right down, still applying that last step', () => {
    const r = stepSpin({ axis: Y, speed: 0.05, elapsed: 1 }, 0.05)
    expect(r.spin).toBeNull()
    expect(r.angle).toBeGreaterThan(0)
  })

  it('stops after the time limit', () => {
    expect(stepSpin({ axis: Y, speed: 6, elapsed: 4.99 }, 0.05).spin).toBeNull()
  })

  it('does not jump after a stalled frame, and ignores negative time', () => {
    expect(stepSpin(spin, 5).angle).toBeCloseTo(0.6, 9)
    const none = stepSpin(spin, -1)
    expect(none.angle).toBe(0)
    expect(none.spin!.speed).toBe(6)
  })

  it('slows to a stop in a bounded total turn', () => {
    let s: typeof spin | null = spin
    let total = 0
    for (let i = 0; i < 400 && s; i++) {
      const r = stepSpin(s, 0.033)
      total += r.angle
      s = r.spin
    }
    expect(s).toBeNull()
    expect(total).toBeGreaterThan(2)
    expect(total).toBeLessThan(3.2)
  })
})

describe('sameRotation', () => {
  it('is true for the same orientation, including its negative, and false otherwise', () => {
    const q = about(Y, 0.7)
    expect(sameRotation(q, q)).toBe(true)
    expect(sameRotation(q, [-q[0], -q[1], -q[2], -q[3]])).toBe(true)
    expect(sameRotation(q, about(Y, 0.71))).toBe(false)
  })
})