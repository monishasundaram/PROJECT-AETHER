import { createStore } from 'zustand/vanilla'
import { useStore } from 'zustand'
import { captureSnapshot, snapshotKey, useSceneStore, type SceneSnapshot } from '@aether/three-engine'

export interface CurrentWorkspace {
  id: string
  name: string
  revision: number
}

export function captureScene(): SceneSnapshot {
  const s = useSceneStore.getState()
  return captureSnapshot({ order: s.order, objects: s.objects, views: s.views })
}

export const currentSceneKey = (): string => snapshotKey(captureScene())

// The scene as it is at startup: what "no unsaved changes" means before anything is saved or loaded.
const initialKey = currentSceneKey()

interface SessionState {
  current: CurrentWorkspace | null
  /** Key of the scene as last saved or loaded. */
  baselineKey: string
  open(current: CurrentWorkspace, baselineKey: string): void
  clear(): void
}

/** Which cloud workspace the scene came from (kept in memory only). */
export const workspaceSession = createStore<SessionState>()((set) => ({
  current: null,
  baselineKey: initialKey,
  open: (current, baselineKey) => set({ current, baselineKey }),
  clear: () => set({ current: null, baselineKey: initialKey }),
}))

export function useWorkspaceSession<T>(selector: (s: SessionState) => T): T {
  return useStore(workspaceSession, selector)
}