import { indexModel } from './hierarchy'
import type { ModelDef, PartDef, Vec3 } from './schema'

export type ExplodeMode = 'authored' | 'radial' | 'axial'
export type Axis = 'x' | 'y' | 'z'

export interface ExplodeConfig {
  mode: ExplodeMode
  /** Used by axial mode. */
  axis: Axis
  /** Multiplier on every authored distance. */
  spread: number
}

export const DEFAULT_EXPLODE: ExplodeConfig = { mode: 'authored', axis: 'y', spread: 1 }

/** partId → full explode offset (at factor 1). */
export type ExplodeLayout = Record<string, Vec3>

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2])
  return l < 1e-9 ? [0, 0, 0] : [v[0] / l, v[1] / l, v[2] / l]
}

/** Center of the assembled model's part positions. */
export function modelCenter(parts: PartDef[]): Vec3 {
  if (parts.length === 0) return [0, 0, 0]
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p.position[i])
      max[i] = Math.max(max[i], p.position[i])
    }
  }
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
}

export function computeExplodeLayout(model: ModelDef, config: ExplodeConfig): ExplodeLayout {
  const parts = indexModel(model).parts
  const center = modelCenter(parts)
  const layout: ExplodeLayout = {}

  for (const p of parts) {
    const authored = normalize(p.explode.direction)
    let dir: Vec3 = authored

    if (config.mode === 'radial') {
      const away = normalize([p.position[0] - center[0], p.position[1] - center[1], p.position[2] - center[2]])
      if (away[0] !== 0 || away[1] !== 0 || away[2] !== 0) dir = away
    } else if (config.mode === 'axial') {
      const i = AXIS_INDEX[config.axis]
      const delta = p.position[i] - center[i]
      const sign = Math.abs(delta) > 1e-6 ? Math.sign(delta) : authored[i] < 0 ? -1 : 1
      dir = [0, 0, 0]
      dir[i] = sign
    }

    const d = p.explode.distance * config.spread
    // "+ 0" normalises -0 to 0 so anchors compare equal to zero.
    layout[p.id] = [dir[0] * d + 0, dir[1] * d + 0, dir[2] * d + 0]
  }
  return layout
}

/** Position of a part at a given explode factor. factor 0 returns the assembled position exactly. */
export function partPosition(part: PartDef, offset: Vec3, factor: number): Vec3 {
  return [
    part.position[0] + offset[0] * factor,
    part.position[1] + offset[1] * factor,
    part.position[2] + offset[2] * factor,
  ]
}