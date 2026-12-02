import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, LIMITS, applyPatch, parseStoredSettings, resetSection, sanitizeSettings } from './settings'

describe('sanitizeSettings', () => {
  it('returns defaults for nothing, garbage and non-objects', () => {
    for (const bad of [undefined, null, 42, 'x', [], {}]) expect(sanitizeSettings(bad)).toEqual(DEFAULT_SETTINGS)
  })

  it('clamps numbers and rejects wrong types', () => {
    const s = sanitizeSettings({ gesture: { sensitivity: 9, grabHoldMs: 'fast', pinchEnter: -1 } })
    expect(s.gesture.sensitivity).toBe(LIMITS.sensitivity[1])
    expect(s.gesture.grabHoldMs).toBe(DEFAULT_SETTINGS.gesture.grabHoldMs)
    expect(s.gesture.pinchEnter).toBe(LIMITS.pinchEnter[0])
    expect(sanitizeSettings({ gesture: { sensitivity: NaN } }).gesture.sensitivity).toBe(1)
    expect(sanitizeSettings({ gesture: { sensitivity: Infinity } }).gesture.sensitivity).toBe(1)
  })

  it('rejects unknown enum values', () => {
    expect(sanitizeSettings({ graphics: { quality: 'ultra' } }).graphics.quality).toBe('medium')
    expect(sanitizeSettings({ gesture: { dominantHand: 'Both' } }).gesture.dominantHand).toBe('Right')
  })

  it('keeps pinch exit above pinch enter', () => {
    const g = sanitizeSettings({ gesture: { pinchEnter: 0.4, pinchExit: 0.3 } }).gesture
    expect(g.pinchEnter).toBe(0.4)
    expect(g.pinchExit).toBe(0.45)
    expect(sanitizeSettings({ gesture: { pinchEnter: 0.6, pinchExit: 0.2 } }).gesture.pinchExit).toBeGreaterThan(0.6)
  })

  it('never leaves the user with no input method', () => {
    const i = sanitizeSettings({ input: { hand: false, mouse: false, keyboard: false } }).input
    expect(i).toMatchObject({ hand: false, mouse: true, keyboard: false })
    expect(sanitizeSettings({ input: { hand: false, mouse: false, keyboard: true } }).input.mouse).toBe(false)
  })

  it('validates the camera device id', () => {
    expect(sanitizeSettings({ camera: { deviceId: 'abc' } }).camera.deviceId).toBe('abc')
    expect(sanitizeSettings({ camera: { deviceId: '' } }).camera.deviceId).toBeNull()
    expect(sanitizeSettings({ camera: { deviceId: 123 } }).camera.deviceId).toBeNull()
  })

  it('drops unknown keys and survives a JSON round trip unchanged', () => {
    expect(sanitizeSettings({ extra: 1, ui: { bogus: true } })).toEqual(DEFAULT_SETTINGS)
    const s = sanitizeSettings({ gesture: { sensitivity: 1.23, pinchEnter: 0.333 }, graphics: { quality: 'low' } })
    expect(sanitizeSettings(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })
})

describe('parseStoredSettings', () => {
  it('falls back to defaults for null and invalid JSON', () => {
    expect(parseStoredSettings(null)).toBe(DEFAULT_SETTINGS)
    expect(parseStoredSettings('{not json')).toBe(DEFAULT_SETTINGS)
  })

  it('reads valid saved settings', () => {
    expect(parseStoredSettings('{"graphics":{"quality":"high"}}').graphics.quality).toBe('high')
  })
})

describe('applyPatch / resetSection', () => {
  const base = DEFAULT_SETTINGS

  it('merges a patch and keeps untouched sections identical', () => {
    const next = applyPatch(base, { graphics: { quality: 'low' } })
    expect(next.graphics.quality).toBe('low')
    expect(next.gesture).toBe(base.gesture)
    expect(next.camera).toBe(base.camera)
  })

  it('returns the same object when nothing changes', () => {
    expect(applyPatch(base, { graphics: { quality: base.graphics.quality } })).toBe(base)
    expect(applyPatch(base, {})).toBe(base)
  })

  it('sanitizes patched values and ignores unknown keys', () => {
    expect(applyPatch(base, { gesture: { sensitivity: 99 } }).gesture.sensitivity).toBe(1.5)
    expect(applyPatch(base, { ui: { bogus: 1 } as never })).toBe(base)
  })

  it('resets only the requested section', () => {
    const changed = applyPatch(base, { graphics: { quality: 'low' }, ui: { showHelp: false } })
    const reset = resetSection(changed, 'graphics')
    expect(reset.graphics).toEqual(base.graphics)
    expect(reset.ui.showHelp).toBe(false)
  })
})