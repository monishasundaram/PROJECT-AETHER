import { describe, expect, it } from 'vitest'
import { EMPTY_RENDER, EMPTY_TRACKING, HISTORY_LENGTH, createMonitorStore, readMemory } from './monitor'

describe('monitor store', () => {
  it('samples the current values into the history', () => {
    const store = createMonitorStore()
    store.getState().setRender({ ...EMPTY_RENDER, fps: 58, frameMs: 17 })
    store.getState().setTracking({ ...EMPTY_TRACKING, fps: 29, inferenceMs: 12 })
    store.getState().sample(1000)
    expect(store.getState().history).toEqual([{ t: 1000, renderFps: 58, trackingFps: 29, inferenceMs: 12, frameMs: 17 }])
  })

  it('keeps only the most recent samples', () => {
    const store = createMonitorStore()
    for (let t = 0; t < HISTORY_LENGTH + 10; t++) store.getState().sample(t)
    const h = store.getState().history
    expect(h).toHaveLength(HISTORY_LENGTH)
    expect(h[0].t).toBe(10)
  })

  it('clears the history', () => {
    const store = createMonitorStore()
    store.getState().sample(1)
    store.getState().clearHistory()
    expect(store.getState().history).toEqual([])
  })
})

describe('readMemory', () => {
  it('converts bytes to megabytes', () => {
    const m = readMemory({ memory: { usedJSHeapSize: 52428800, jsHeapSizeLimit: 2147483648 } })
    expect(m).toEqual({ usedMB: 50, limitMB: 2048 })
  })

  it('returns null where the browser does not report memory', () => {
    expect(readMemory({})).toBeNull()
    expect(readMemory(undefined)).toBeNull()
    expect(readMemory({ memory: { usedJSHeapSize: 'x' } })).toBeNull()
  })
})