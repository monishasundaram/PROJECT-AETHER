import { describe, expect, it } from 'vitest'
import { glowRadius, jointRadius } from './handMapping'

describe('hand dot sizes', () => {
  it('stay the same size on screen at any distance (proportional to distance)', () => {
    for (const tip of [false, true]) {
      expect(jointRadius(16, tip) / 16).toBeCloseTo(jointRadius(3.5, tip) / 3.5, 12)
    }
    expect(glowRadius(16, 0.5) / 16).toBeCloseTo(glowRadius(3.5, 0.5) / 3.5, 12)
  })

  it('make fingertips a little larger than other joints, and both small', () => {
    expect(jointRadius(10, true)).toBeGreaterThan(jointRadius(10, false))
    expect(jointRadius(10, true)).toBeLessThan(0.1)
  })

  it('grow the pinch light as the fingers close, and stay within limits', () => {
    expect(glowRadius(10, 1)).toBeGreaterThan(glowRadius(10, 0))
    expect(glowRadius(10, -5)).toBe(glowRadius(10, 0))
    expect(glowRadius(10, 5)).toBe(glowRadius(10, 1))
  })
})