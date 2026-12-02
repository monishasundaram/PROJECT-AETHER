import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

export interface RenderStats {
  fps: number
  frameMs: number
  worstFrameMs: number
  /** Draw calls and triangles in the last frame. */
  calls: number
  triangles: number
  /** Resources currently alive on the GPU. */
  geometries: number
  textures: number
}

const REPORT_EVERY_S = 0.5

/** Measures real render performance inside the canvas and reports it twice a second. */
export function RenderStatsReporter({ onStats }: { onStats: (stats: RenderStats) => void }) {
  const acc = useRef({ frames: 0, seconds: 0, worst: 0 })

  useFrame((state, delta) => {
    const a = acc.current
    a.frames += 1
    a.seconds += delta
    a.worst = Math.max(a.worst, delta)
    if (a.seconds < REPORT_EVERY_S) return

    const { render, memory } = state.gl.info
    onStats({
      fps: a.frames / a.seconds,
      frameMs: (a.seconds / a.frames) * 1000,
      worstFrameMs: a.worst * 1000,
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
    })
    a.frames = 0
    a.seconds = 0
    a.worst = 0
  })

  return null
}