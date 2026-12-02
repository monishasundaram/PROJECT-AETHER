import { describe, expect, it } from 'vitest'
import { OneEuroFilter, SMOOTHING_PRESETS } from './OneEuroFilter'

const FRAME_MS = 1000 / 30
const run = (preset: keyof typeof SMOOTHING_PRESETS, signal: (i: number) => number, frames: number) => {
  const f = new OneEuroFilter(SMOOTHING_PRESETS[preset])
  const out: number[] = []
  for (let i = 0; i < frames; i++) out.push(f.filter(signal(i), i * FRAME_MS))
  return out
}

describe('smoothing presets', () => {
  it('smooth removes more jitter than responsive on a still hand', () => {
    const noisy = (i: number) => 0.5 + (i % 2 ? 0.003 : -0.003)
    const spread = (preset: keyof typeof SMOOTHING_PRESETS) => {
      const tail = run(preset, noisy, 60).slice(-20)
      return Math.max(...tail) - Math.min(...tail)
    }
    expect(spread('smooth')).toBeLessThan(spread('responsive'))
  })

  it('responsive lags less than smooth on steady movement', () => {
    const ramp = (i: number) => (i / 30) * 0.5
    const error = (preset: keyof typeof SMOOTHING_PRESETS) => Math.abs(run(preset, ramp, 31).at(-1)! - ramp(30))
    expect(error('responsive')).toBeLessThan(error('smooth'))
  })
})