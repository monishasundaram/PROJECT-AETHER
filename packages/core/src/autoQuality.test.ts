import { describe, expect, it } from 'vitest'
import { AutoQuality, lowerQuality } from './autoQuality'
import { sanitizeSettings, type Quality } from './settings'

const feed = (aq: AutoQuality, fps: number, n: number, quality: Quality = 'high') => {
  const out: Array<Quality | null> = []
  for (let i = 0; i < n; i++) out.push(aq.update(fps, quality))
  return out
}

describe('lowerQuality', () => {
  it('steps down one level at a time and stops at the bottom', () => {
    expect(lowerQuality('high')).toBe('medium')
    expect(lowerQuality('medium')).toBe('low')
    expect(lowerQuality('low')).toBeNull()
  })
})

describe('AutoQuality', () => {
  it('does nothing while the frame rate is healthy', () => {
    expect(feed(new AutoQuality(), 60, 40).every((r) => r === null)).toBe(true)
  })

  it('steps down after a sustained low frame rate, following the warm-up', () => {
    const aq = new AutoQuality()
    feed(aq, 30, 5) // warm-up
    const out = feed(aq, 15, 8)
    expect(out.slice(0, 7).every((r) => r === null)).toBe(true)
    expect(out[7]).toBe('medium')
  })

  it('ignores low samples during the warm-up', () => {
    expect(feed(new AutoQuality(), 10, 5).every((r) => r === null)).toBe(true)
  })

  it('a single healthy sample breaks the streak', () => {
    const aq = new AutoQuality()
    feed(aq, 30, 5)
    feed(aq, 15, 7)
    feed(aq, 40, 1)
    expect(feed(aq, 15, 7).every((r) => r === null)).toBe(true)
  })

  it('treats "no measurement" (0 or NaN) as a break, never as a slow frame', () => {
    const aq = new AutoQuality()
    feed(aq, 30, 5)
    feed(aq, 15, 7)
    expect(aq.update(0, 'high')).toBeNull()
    expect(aq.update(NaN, 'high')).toBeNull()
    expect(feed(aq, 15, 7).every((r) => r === null)).toBe(true)
  })

  it('waits for the scene to settle again after a step-down', () => {
    const aq = new AutoQuality()
    feed(aq, 30, 5)
    expect(feed(aq, 15, 8, 'high')[7]).toBe('medium')
    expect(feed(aq, 15, 5, 'medium').every((r) => r === null)).toBe(true) // warm-up again
    expect(feed(aq, 15, 8, 'medium')[7]).toBe('low')
  })

  it('never goes below the lowest quality', () => {
    const aq = new AutoQuality()
    feed(aq, 30, 5, 'low')
    expect(feed(aq, 5, 40, 'low').every((r) => r === null)).toBe(true)
  })

  it('accepts a custom configuration, and reset clears progress', () => {
    const aq = new AutoQuality({ lowFps: 30, lowSeconds: 2, warmupSeconds: 0 })
    expect(aq.update(25, 'high')).toBeNull()
    expect(aq.update(25, 'high')).toBe('medium')
    aq.update(25, 'high')
    aq.reset()
    expect(aq.update(25, 'high')).toBeNull()
  })
})

describe('autoQuality setting', () => {
  it('defaults to on and only accepts booleans', () => {
    expect(sanitizeSettings({}).graphics.autoQuality).toBe(true)
    expect(sanitizeSettings({ graphics: { autoQuality: false } }).graphics.autoQuality).toBe(false)
    expect(sanitizeSettings({ graphics: { autoQuality: 'no' } }).graphics.autoQuality).toBe(true)
  })
})