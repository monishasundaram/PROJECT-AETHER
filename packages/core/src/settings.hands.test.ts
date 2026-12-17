import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, applyPatch, sanitizeSettings } from './settings'

describe('3D hands setting', () => {
  it('defaults to on and only accepts booleans', () => {
    expect(DEFAULT_SETTINGS.ui.showHands3d).toBe(true)
    expect(sanitizeSettings({ ui: { showHands3d: false } }).ui.showHands3d).toBe(false)
    expect(sanitizeSettings({ ui: { showHands3d: 'off' } }).ui.showHands3d).toBe(true)
  })

  it('can be switched off with a patch', () => {
    expect(applyPatch(DEFAULT_SETTINGS, { ui: { showHands3d: false } }).ui.showHands3d).toBe(false)
  })
})

describe('hand touch setting', () => {
  it('defaults to on and only accepts booleans', () => {
    expect(DEFAULT_SETTINGS.ui.handTouch).toBe(true)
    expect(sanitizeSettings({ ui: { handTouch: false } }).ui.handTouch).toBe(false)
    expect(sanitizeSettings({ ui: { handTouch: 'no' } }).ui.handTouch).toBe(true)
    expect(applyPatch(DEFAULT_SETTINGS, { ui: { handTouch: false } }).ui.handTouch).toBe(false)
  })
})

describe('hand joints setting', () => {
  it('defaults to on and only accepts booleans', () => {
    expect(DEFAULT_SETTINGS.ui.handJoints).toBe(true)
    expect(sanitizeSettings({ ui: { handJoints: false } }).ui.handJoints).toBe(false)
    expect(sanitizeSettings({ ui: { handJoints: 'off' } }).ui.handJoints).toBe(true)
    expect(applyPatch(DEFAULT_SETTINGS, { ui: { handJoints: false } }).ui.handJoints).toBe(false)
  })
})

describe('HUD setting', () => {
  it('defaults to on and only accepts booleans', () => {
    expect(DEFAULT_SETTINGS.ui.showHud).toBe(true)
    expect(sanitizeSettings({ ui: { showHud: false } }).ui.showHud).toBe(false)
    expect(sanitizeSettings({ ui: { showHud: 'no' } }).ui.showHud).toBe(true)
    expect(applyPatch(DEFAULT_SETTINGS, { ui: { showHud: false } }).ui.showHud).toBe(false)
  })
})