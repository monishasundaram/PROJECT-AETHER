import { createStore, type StoreApi } from 'zustand/vanilla'

export interface TrackingMetrics {
  fps: number
  inferenceMs: number
  delegate: 'GPU' | 'CPU' | null
  hands: number
}

export interface RenderStatsSample {
  fps: number
  frameMs: number
  worstFrameMs: number
  calls: number
  triangles: number
  geometries: number
  textures: number
}

export interface CameraStats {
  label: string
  width: number
  height: number
  frameRate: number | null
}

export interface MemoryStats {
  usedMB: number
  limitMB: number
}

export interface HistorySample {
  t: number
  renderFps: number
  trackingFps: number
  inferenceMs: number
  frameMs: number
}

export const HISTORY_LENGTH = 120
export const EMPTY_TRACKING: TrackingMetrics = { fps: 0, inferenceMs: 0, delegate: null, hands: 0 }
export const EMPTY_RENDER: RenderStatsSample = {
  fps: 0,
  frameMs: 0,
  worstFrameMs: 0,
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
}

export interface MonitorState {
  tracking: TrackingMetrics
  render: RenderStatsSample
  camera: CameraStats | null
  memory: MemoryStats | null
  history: readonly HistorySample[]
  setTracking(v: TrackingMetrics): void
  setRender(v: RenderStatsSample): void
  setCamera(v: CameraStats | null): void
  setMemory(v: MemoryStats | null): void
  /** Appends the current values to the history (call about once a second). */
  sample(t: number): void
  clearHistory(): void
}

export type MonitorStore = StoreApi<MonitorState>

export function createMonitorStore(): MonitorStore {
  return createStore<MonitorState>((set, get) => ({
    tracking: EMPTY_TRACKING,
    render: EMPTY_RENDER,
    camera: null,
    memory: null,
    history: [],
    setTracking: (tracking) => set({ tracking }),
    setRender: (render) => set({ render }),
    setCamera: (camera) => set({ camera }),
    setMemory: (memory) => set({ memory }),
    sample: (t) => {
      const { render, tracking, history } = get()
      const next = [
        ...history,
        { t, renderFps: render.fps, trackingFps: tracking.fps, inferenceMs: tracking.inferenceMs, frameMs: render.frameMs },
      ]
      set({ history: next.length > HISTORY_LENGTH ? next.slice(next.length - HISTORY_LENGTH) : next })
    },
    clearHistory: () => set({ history: [] }),
  }))
}

/** JS heap usage. Only Chromium browsers expose it; others return null. */
export function readMemory(perf: unknown = globalThis.performance): MemoryStats | null {
  const m = (perf as { memory?: { usedJSHeapSize?: unknown; jsHeapSizeLimit?: unknown } } | undefined)?.memory
  if (!m || typeof m.usedJSHeapSize !== 'number' || typeof m.jsHeapSizeLimit !== 'number') return null
  return { usedMB: m.usedJSHeapSize / 1048576, limitMB: m.jsHeapSizeLimit / 1048576 }
}