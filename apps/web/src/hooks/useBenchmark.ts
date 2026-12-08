import { useCallback, useEffect, useRef, useState } from 'react'
import { BenchmarkRecorder, type BenchmarkSummary } from '@aether/core'
import { getModel, indexModel } from '@aether/engineering'
import { useSceneStore } from '@aether/three-engine'
import { monitorStore, settingsStore } from '../lib/stores'

export interface SceneInfo {
  objects: number
  parts: number
}

export type BenchmarkState =
  | { phase: 'idle' }
  | { phase: 'running'; elapsed: number; total: number }
  | { phase: 'done'; summary: BenchmarkSummary; total: number; quality: string; scene: SceneInfo }
  | { phase: 'failed'; reason: string }

function describeScene(): SceneInfo {
  const s = useSceneStore.getState()
  let parts = 0
  for (const id of s.order) {
    const modelId = s.objects[id]?.modelId
    const model = modelId ? getModel(modelId) : undefined
    if (model) parts += indexModel(model).parts.length
  }
  return { objects: s.order.length, parts }
}

/** Samples the monitor once a second while the scene is left alone. */
export function useBenchmark() {
  const [state, setState] = useState<BenchmarkState>({ phase: 'idle' })
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stop = useCallback(() => {
    if (timer.current !== null) {
      clearInterval(timer.current)
      timer.current = null
    }
  }, [])
  useEffect(() => stop, [stop])

  const start = useCallback(
    (seconds: number) => {
      if (timer.current !== null) return
      const quality = settingsStore.getState().settings.graphics.quality
      const scene = describeScene()
      const recorder = new BenchmarkRecorder()
      let lastRender = monitorStore.getState().render
      setState({ phase: 'running', elapsed: 0, total: seconds })

      timer.current = setInterval(() => {
        if (settingsStore.getState().settings.graphics.quality !== quality) {
          stop()
          setState({
            phase: 'failed',
            reason: 'Graphics quality changed during the run (automatic step-down?). Turn off "Lower quality automatically" in Settings and try again.',
          })
          return
        }
        if (describeScene().parts !== scene.parts) {
          stop()
          setState({ phase: 'failed', reason: 'The scene changed during the run. Leave it alone while the benchmark runs.' })
          return
        }

        const { render, tracking, memory } = monitorStore.getState()
        // The render stats object is replaced twice a second while the 3D view is drawing.
        const fresh = render !== lastRender
        lastRender = render
        recorder.add(
          fresh && document.visibilityState === 'visible'
            ? {
                renderFps: render.fps,
                frameMs: render.frameMs,
                worstFrameMs: render.worstFrameMs,
                trackingFps: tracking.fps,
                inferenceMs: tracking.inferenceMs,
                triangles: render.triangles,
                geometries: render.geometries,
                textures: render.textures,
                heapMB: memory?.usedMB ?? null,
              }
            : null,
        )

        const elapsed = recorder.tickCount
        if (elapsed < seconds) {
          setState({ phase: 'running', elapsed, total: seconds })
          return
        }
        stop()
        const outcome = recorder.finish()
        setState(
          outcome.ok
            ? { phase: 'done', summary: outcome.summary, total: seconds, quality, scene }
            : { phase: 'failed', reason: outcome.reason },
        )
      }, 1000)
    },
    [stop],
  )

  const cancel = useCallback(() => {
    stop()
    setState({ phase: 'idle' })
  }, [stop])

  return { state, start, cancel }
}