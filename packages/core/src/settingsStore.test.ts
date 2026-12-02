import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from './settings'
import { SETTINGS_KEY, createSettingsStore } from './settingsStore'
import { memoryStorage, type StorageLike } from './storage'

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const immediate = { debounceMs: 0 }

describe('settings store', () => {
  it('starts with defaults when nothing is saved', () => {
    const store = createSettingsStore(memoryStorage(), immediate)
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS)
    expect(store.getState().saveError).toBeNull()
  })

  it('loads saved settings and fills in the rest with defaults', () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ gesture: { sensitivity: 1.2 } }) })
    const s = createSettingsStore(storage, immediate).getState().settings
    expect(s.gesture.sensitivity).toBe(1.2)
    expect(s.graphics).toEqual(DEFAULT_SETTINGS.graphics)
  })

  it('persists changes across a restart', () => {
    const storage = memoryStorage()
    createSettingsStore(storage, immediate).getState().update({ graphics: { quality: 'low' }, camera: { deviceId: 'cam-1' } })
    const again = createSettingsStore(storage, immediate).getState().settings
    expect(again.graphics.quality).toBe('low')
    expect(again.camera.deviceId).toBe('cam-1')
  })

  it('sanitizes values before saving them', () => {
    const storage = memoryStorage()
    createSettingsStore(storage, immediate).getState().update({ gesture: { sensitivity: 99 } })
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)!).gesture.sensitivity).toBe(1.5)
  })

  it('debounces saves, and flush writes immediately', () => {
    vi.useFakeTimers()
    const storage = memoryStorage()
    const setItem = vi.spyOn(storage, 'setItem')
    const store = createSettingsStore(storage)
    store.getState().update({ gesture: { sensitivity: 1.1 } })
    store.getState().update({ gesture: { sensitivity: 1.2 } })
    expect(setItem).not.toHaveBeenCalled()
    vi.advanceTimersByTime(250)
    expect(setItem).toHaveBeenCalledTimes(1)
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)!).gesture.sensitivity).toBe(1.2)

    store.getState().update({ ui: { showHelp: false } })
    store.getState().flush()
    expect(setItem).toHaveBeenCalledTimes(2)
  })

  it('resets one section or everything', () => {
    const store = createSettingsStore(memoryStorage(), immediate)
    store.getState().update({ graphics: { quality: 'low' }, ui: { showHelp: false } })
    store.getState().reset('graphics')
    expect(store.getState().settings.graphics.quality).toBe('medium')
    expect(store.getState().settings.ui.showHelp).toBe(false)
    store.getState().reset()
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS)
  })

  it('reports a failed save, keeps the new value, and recovers', () => {
    let fail = true
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        if (fail) throw new Error('quota exceeded')
      },
      removeItem: () => {},
    }
    const store = createSettingsStore(storage, immediate)
    store.getState().update({ ui: { showHelp: false } })
    expect(store.getState().saveError).toBe('quota exceeded')
    expect(store.getState().settings.ui.showHelp).toBe(false)
    fail = false
    store.getState().update({ ui: { showHelp: true } })
    expect(store.getState().saveError).toBeNull()
  })

  it('does not notify subscribers when nothing changed', () => {
    const store = createSettingsStore(memoryStorage(), immediate)
    const listener = vi.fn()
    store.subscribe(listener)
    store.getState().update({ ui: { showHelp: DEFAULT_SETTINGS.ui.showHelp } })
    expect(listener).not.toHaveBeenCalled()
  })

  it('exposes whether storage is persistent', () => {
    expect(createSettingsStore(memoryStorage(), { persistent: false }).getState().persistent).toBe(false)
  })
})