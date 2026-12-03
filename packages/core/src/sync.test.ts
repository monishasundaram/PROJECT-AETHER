import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, applyPatch } from './settings'
import { settingsForUpload, settingsFromCloud } from './sync'

describe('settings sync', () => {
  const local = applyPatch(DEFAULT_SETTINGS, { camera: { deviceId: 'local-cam' }, graphics: { quality: 'high' } })

  it('never uploads the camera device id', () => {
    expect(settingsForUpload(local).camera.deviceId).toBeNull()
    expect(settingsForUpload(local).graphics.quality).toBe('high')
  })

  it('applies cloud values but keeps this machine’s camera', () => {
    const remote = {
      ...DEFAULT_SETTINGS,
      camera: { deviceId: 'other-pc-cam', autoStart: true },
      graphics: { quality: 'low', showGrid: false },
      gesture: { ...DEFAULT_SETTINGS.gesture, sensitivity: 99 },
    }
    const next = settingsFromCloud(local, remote)!
    expect(next.camera).toEqual({ deviceId: 'local-cam', autoStart: true })
    expect(next.graphics).toMatchObject({ quality: 'low', showGrid: false })    
    expect(next.gesture.sensitivity).toBe(1.5)
  })

  it('rejects data that is not an object', () => {
    for (const bad of [null, 'x', 3, [1]]) expect(settingsFromCloud(local, bad)).toBeNull()
  })

  it('returns the same object when nothing would change', () => {
    expect(settingsFromCloud(DEFAULT_SETTINGS, settingsForUpload(DEFAULT_SETTINGS))).toBe(DEFAULT_SETTINGS)
  })
})