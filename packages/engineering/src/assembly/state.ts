import { indexModel } from '../hierarchy'
import { identityQuat, type Quat } from '../quat'
import type { ModelDef, PartDef, Vec3 } from '../schema'
import type { AssemblySpec } from './spec'

export interface PartPose {
  /** Position in model space. */
  position: Vec3
  /** Rotation relative to the part's assembled orientation. Identity = as assembled. */
  delta: Quat
}

export interface AssemblyState {
  poses: Record<string, PartPose>
  /** true = installed at its seat. Replaced (new object) only when installation changes. */
  placed: Record<string, boolean>
}

export const homePose = (part: PartDef): PartPose => ({
  position: [part.position[0], part.position[1], part.position[2]],
  delta: identityQuat(),
})

/** Lays the loose parts out on a half-ellipse behind and beside the model, resting on the floor. */
export function trayLayout(model: ModelDef, spec: AssemblySpec): Record<string, Vec3> {
  const loose = indexModel(model).parts.filter((p) => p.id !== spec.anchor)
  const n = loose.length
  const rx = Math.min(5.5, Math.max(3.4, 2.4 + 0.2 * n))
  const rz = rx * 0.6
  const floorY = -model.restY + 0.45
  const out: Record<string, Vec3> = {}

  loose.forEach((p, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const theta = Math.PI * (0.05 + 0.9 * t)
    const k = i % 2 === 0 ? 1 : 0.72 // alternate two rows so neighbours don't overlap
    out[p.id] = [-rx * Math.cos(theta) * k, floorY, -rz * Math.sin(theta) * k - 0.5]
  })
  return out
}

export function createAssembly(model: ModelDef, spec: AssemblySpec, mode: 'scatter' | 'assembled'): AssemblyState {
  const tray = trayLayout(model, spec)
  const poses: Record<string, PartPose> = {}
  const placed: Record<string, boolean> = {}

  for (const p of indexModel(model).parts) {
    const isPlaced = mode === 'assembled' || p.id === spec.anchor
    placed[p.id] = isPlaced
    poses[p.id] = isPlaced ? homePose(p) : { position: tray[p.id], delta: identityQuat() }
  }
  return { poses, placed }
}

/** Moves a part. Keeps the `placed` object identity so subscribers to it don't re-render. */
export function setPose(state: AssemblyState, partId: string, pose: PartPose): AssemblyState {
  return { ...state, poses: { ...state.poses, [partId]: pose } }
}

/** Installs a part: exactly at its assembled pose. */
export function placePart(model: ModelDef, state: AssemblyState, partId: string): AssemblyState {
  const part = indexModel(model).byId.get(partId)
  if (!part || part.kind !== 'part') return state
  return {
    poses: { ...state.poses, [partId]: homePose(part) },
    placed: { ...state.placed, [partId]: true },
  }
}

/** Takes a part out of the assembly. It stays where it was until moved. */
export function detachPart(state: AssemblyState, partId: string): AssemblyState {
  if (!state.placed[partId]) return state
  return { ...state, placed: { ...state.placed, [partId]: false } }
}