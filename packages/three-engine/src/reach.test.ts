import { describe, expect, it } from 'vitest'
import { REACH_MIN, REACH_STANDOFF, reachTarget, smoothToward } from './reach'

const hover = (distance: number) => ({ distance, grabbing: false, surface: null })

describe('reachTarget', () => {
  it('uses the hand\'s size-based depth when nothing is pointed at', () => {
    expect(reachTarget(null, 9, 16)).toBe(9)
  })

  it('rests just in front of whatever is pointed at, or held', () => {
    expect(reachTarget(hover(6), 9, 16)).toBeCloseTo(6 - REACH_STANDOFF, 9)
    expect(reachTarget({ distance: 6, grabbing: true, surface: null }, 9, 16)).toBeCloseTo(6 - REACH_STANDOFF, 9)
  })

  it('stays within the allowed range', () => {
    expect(reachTarget(hover(0.2), 9, 16)).toBe(REACH_MIN)
    expect(reachTarget(hover(40), 9, 16)).toBe(16)
  })

  it('ignores a nonsense distance', () => {
    expect(reachTarget(hover(Number.NaN), 9, 16)).toBe(9)
  })
})

describe('smoothToward', () => {
  it('moves toward the target without overshooting, and arrives', () => {
    let v = 9
    for (let i = 0; i < 200; i++) {
      v = smoothToward(v, 5, 1 / 60)
      expect(v).toBeGreaterThanOrEqual(5)
      expect(v).toBeLessThanOrEqual(9)
    }
    expect(v).toBe(5)
  })

  it('is frame-rate independent: two half steps equal one whole step', () => {
    const whole = smoothToward(9, 5, 0.04)
    const half = smoothToward(smoothToward(9, 5, 0.02), 5, 0.02)
    expect(half).toBeCloseTo(whole, 6)
  })

  it('does not jump after a long stall, and handles bad input', () => {
    const next = smoothToward(9, 5, 5)
    expect(next).toBeGreaterThan(5)
    expect(smoothToward(9, 5, 0)).toBe(9)
    expect(smoothToward(9, 5, -1)).toBe(9)
    expect(smoothToward(Number.NaN, 5, 0.016)).toBe(5)
  })
})