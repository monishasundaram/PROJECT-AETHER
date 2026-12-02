import { describe, expect, it } from 'vitest'
import { QUALITY_PROFILES } from './quality'

describe('quality profiles', () => {
  it('get progressively more expensive', () => {
    const { low, medium, high } = QUALITY_PROFILES
    expect(low.dpr[1]).toBeLessThan(medium.dpr[1])
    expect(medium.dpr[1]).toBeLessThan(high.dpr[1])
    expect(low.antialias).toBe(false)
    expect(medium.antialias && high.antialias).toBe(true)
  })

  it('never ask for less than one pixel per CSS pixel at the low end', () => {
    for (const p of Object.values(QUALITY_PROFILES)) expect(p.dpr[0]).toBeGreaterThanOrEqual(1)
  })
})