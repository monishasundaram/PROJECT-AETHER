import { useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import {
  createMonitorStore,
  createSettingsStore,
  resolveStorage,
  startSession,
  type MonitorState,
  type SettingsState,
} from '@aether/core'
import { logBuffer, type LogEntry } from '@aether/shared'

export const APP_VERSION = '0.1.0'

const resolved = resolveStorage()
export const appStorage = resolved.storage
export const storagePersistent = resolved.persistent
export const settingsStore = createSettingsStore(resolved.storage, { persistent: resolved.persistent })
export const monitorStore = createMonitorStore()
export const session = startSession(resolved.storage)

export function useSettings<T>(selector: (s: SettingsState) => T): T {
  return useStore(settingsStore, selector)
}
export function useMonitor<T>(selector: (s: MonitorState) => T): T {
  return useStore(monitorStore, selector)
}
export function useLogs(): readonly LogEntry[] {
  return useSyncExternalStore(logBuffer.subscribe, logBuffer.get)
}