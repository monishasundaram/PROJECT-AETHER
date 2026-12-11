import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, HAND_ROTATIONS, applyPatch, sanitizeSettings } from './settings'

describe('rotation settings', () => {
  it('default to full wrist rotation with flick to spin', () => {
    expect(DEFAULT_SETTINGS.input.rotation).toBe('full')
    expect(DEFAULT_SETTINGS.input.flickSpin).toBe(true)
    expect(HAND_ROTATIONS).toEqual(['full', 'roll'])
  })

  it('only accept known values', () => {
    expect(sanitizeSettings({ input: { rotation: 'roll' } }).input.rotation).toBe('roll')
    expect(sanitizeSettings({ input: { rotation: 'banana' } }).input.rotation).toBe('full')
    expect(sanitizeSettings({ input: { flickSpin: false } }).input.flickSpin).toBe(false)
    expect(sanitizeSettings({ input: { flickSpin: 'no' } }).input.flickSpin).toBe(true)
  })

  it('can be changed with a patch', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { input: { rotation: 'roll', flickSpin: false } })
    expect(next.input).toMatchObject({ rotation: 'roll', flickSpin: false })
  })
})