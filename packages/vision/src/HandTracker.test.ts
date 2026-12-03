import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mp = vi.hoisted(() => ({ forVisionTasks: vi.fn(), createFromOptions: vi.fn() }))

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: mp.forVisionTasks },
  HandLandmarker: { createFromOptions: mp.createFromOptions },
}))

import { HandTracker, type VisionSource } from './HandTracker'

const A: VisionSource = { label: 'a', wasmUrl: '/a/wasm', modelUrl: '/a/model.task' }
const B: VisionSource = { label: 'b', wasmUrl: '/b/wasm', modelUrl: '/b/model.task' }
const landmarker = () => ({ close: vi.fn(), detectForVideo: vi.fn() })

beforeEach(() => {
  mp.forVisionTasks.mockReset().mockImplementation(async (wasm: string) => ({ wasm }))
  mp.createFromOptions.mockReset()
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('HandTracker asset sources', () => {
  it('uses the first source with the GPU delegate when it works', async () => {
    mp.createFromOptions.mockResolvedValue(landmarker())
    const tracker = new HandTracker([A, B])
    await tracker.init()

    expect(tracker.delegate).toBe('GPU')
    expect(mp.forVisionTasks).toHaveBeenCalledTimes(1)
    expect(mp.forVisionTasks).toHaveBeenCalledWith('/a/wasm')
    expect(mp.createFromOptions).toHaveBeenCalledTimes(1)
    const options = mp.createFromOptions.mock.calls[0][1]
    expect(options.baseOptions).toMatchObject({ modelAssetPath: '/a/model.task', delegate: 'GPU' })
    expect(options).toMatchObject({ runningMode: 'VIDEO', numHands: 2 })
  })

  it('falls back to the CPU delegate on the same source when the GPU fails', async () => {
    mp.createFromOptions.mockRejectedValueOnce(new Error('no gpu')).mockResolvedValueOnce(landmarker())
    const tracker = new HandTracker([A, B])
    await tracker.init()

    expect(tracker.delegate).toBe('CPU')
    expect(mp.forVisionTasks).toHaveBeenCalledTimes(1)
    expect(mp.createFromOptions.mock.calls[1][1].baseOptions).toMatchObject({
      modelAssetPath: '/a/model.task',
      delegate: 'CPU',
    })
  })

  it('moves on to the next source when the first cannot be loaded at all', async () => {
    mp.createFromOptions.mockImplementation(async (_fileset, options) => {
      if (options.baseOptions.modelAssetPath.startsWith('/a/')) throw new Error('404')
      return landmarker()
    })
    const tracker = new HandTracker([A, B])
    await tracker.init()

    expect(mp.forVisionTasks.mock.calls.map((c) => c[0])).toEqual(['/a/wasm', '/b/wasm'])
    expect(tracker.delegate).toBe('GPU')
  })

  it('treats a missing wasm runtime as a failed source', async () => {
    mp.forVisionTasks.mockImplementation(async (wasm: string) => {
      if (wasm === '/a/wasm') throw new Error('missing wasm')
      return { wasm }
    })
    mp.createFromOptions.mockResolvedValue(landmarker())
    await new HandTracker([A, B]).init()

    expect(mp.createFromOptions).toHaveBeenCalledTimes(1)
    expect(mp.createFromOptions.mock.calls[0][1].baseOptions.modelAssetPath).toBe('/b/model.task')
  })

  it('reports every failure when no source works', async () => {
    mp.createFromOptions.mockRejectedValue(new Error('boom'))
    await expect(new HandTracker([A, B]).init()).rejects.toThrow(/a: boom; b: boom/)
  })

  it('refuses to detect before init', () => {
    expect(() => new HandTracker([A]).detect({} as HTMLVideoElement, 1)).toThrow(/not initialized/)
  })
})