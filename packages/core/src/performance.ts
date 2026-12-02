import type { MemoryStats, RenderStatsSample, TrackingMetrics } from './monitor'
import type { Quality } from './settings'

export interface Advice {
  tone: 'warn' | 'error'
  text: string
}

export interface PerfInput {
  render: RenderStatsSample
  tracking: TrackingMetrics
  cameraActive: boolean
  quality: Quality
  memory: MemoryStats | null
}

/** Plain-language guidance from the measured numbers. Empty when everything is healthy. */
export function assessPerformance(i: PerfInput): Advice[] {
  const out: Advice[] = []
  const { render, tracking } = i

  if (render.fps > 0) {
    const fps = render.fps.toFixed(1)
    const lowest = i.quality === 'low'
    if (render.fps < 24) {
      out.push({
        tone: 'error',
        text: `Rendering at ${fps} FPS, well below the 30 FPS target. ${
          lowest
            ? 'Graphics quality is already at its lowest: close other apps or remove models from the scene.'
            : 'Lower graphics quality in Settings.'
        }`,
      })
    } else if (render.fps < 30) {
      out.push({
        tone: 'warn',
        text: `Rendering at ${fps} FPS, just under the 30 FPS target.${lowest ? '' : ' Consider lowering graphics quality in Settings.'}`,
      })
    }
  }

  if (i.cameraActive && tracking.fps > 0) {
    if (tracking.fps < 20) {
      out.push({
        tone: 'warn',
        text: `Hand tracking is running at ${tracking.fps.toFixed(1)} FPS, so gestures may feel laggy. Improve lighting and close other apps that use the camera or GPU.`,
      })
    }
    if (tracking.inferenceMs > 33) {
      out.push({
        tone: 'warn',
        text: `Hand detection takes ${tracking.inferenceMs.toFixed(0)} ms per frame, longer than a 30 FPS frame budget.`,
      })
    }
    if (tracking.delegate === 'CPU') {
      out.push({ tone: 'warn', text: 'Hand tracking is using the CPU fallback instead of the GPU, which is slower.' })
    }
  }

  if (i.memory && i.memory.limitMB > 0 && i.memory.usedMB / i.memory.limitMB > 0.8) {
    out.push({
      tone: 'warn',
      text: `JavaScript memory use is ${Math.round((i.memory.usedMB / i.memory.limitMB) * 100)}% of the browser limit.`,
    })
  }
  return out
}