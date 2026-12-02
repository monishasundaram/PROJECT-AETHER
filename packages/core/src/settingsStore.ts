import { createStore, type StoreApi } from 'zustand/vanilla'
import { createLogger } from '@aether/shared'
import {
  DEFAULT_SETTINGS,
  applyPatch,
  parseStoredSettings,
  resetSection,
  stabilize,
  type Settings,
  type SettingsPatch,
  type SettingsSection,
} from './settings'
import type { StorageLike } from './storage'

export const SETTINGS_KEY = 'aether.settings.v1'

export interface SettingsState {
  settings: Settings
  /** False when browser storage is unavailable: settings last for this session only. */
  persistent: boolean
  /** Message from the last failed save, or null. */
  saveError: string | null
  update(patch: SettingsPatch): void
  reset(section?: SettingsSection): void
  /** Writes any pending change immediately (call on page hide). */
  flush(): void
}

export type SettingsStore = StoreApi<SettingsState>

export interface SettingsStoreOptions {
  persistent?: boolean
  /** Delay before saving, so dragging a slider doesn't write on every tick. 0 = save immediately. */
  debounceMs?: number
}

export function createSettingsStore(storage: StorageLike, options: SettingsStoreOptions = {}): SettingsStore {
  const { persistent = true, debounceMs = 250 } = options
  const log = createLogger('settings')
  let timer: ReturnType<typeof setTimeout> | null = null
  let dirty = false

  const load = (): Settings => {
    try {
      return parseStoredSettings(storage.getItem(SETTINGS_KEY))
    } catch (err) {
      log.warn('Could not read saved settings; using defaults', err)
      return DEFAULT_SETTINGS
    }
  }

  return createStore<SettingsState>((set, get) => {
    const write = () => {
      timer = null
      if (!dirty) return
      dirty = false
      try {
        storage.setItem(SETTINGS_KEY, JSON.stringify(get().settings))
        if (get().saveError !== null) set({ saveError: null })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        log.error('Could not save settings', message)
        set({ saveError: message })
      }
    }

    const schedule = () => {
      dirty = true
      if (debounceMs <= 0) return write()
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(write, debounceMs)
    }

    const change = (next: Settings) => {
      if (next === get().settings) return
      set({ settings: next })
      schedule()
    }

    return {
      settings: load(),
      persistent,
      saveError: null,
      update: (patch) => change(applyPatch(get().settings, patch)),
      reset: (section) =>
        change(section ? resetSection(get().settings, section) : stabilize(get().settings, DEFAULT_SETTINGS)),
      flush: () => {
        if (timer !== null) clearTimeout(timer)
        write()
      },
    }
  })
}