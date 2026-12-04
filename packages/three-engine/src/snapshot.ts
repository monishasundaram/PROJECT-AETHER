import { DEFAULT_EXPLODE, getModel, type ExplodeConfig } from '@aether/engineering'
import { clamp, clampPosition, clampScale } from './math'
import type { ModelView, Quat, SceneObjectData, Vec3 } from './types'

export const SNAPSHOT_VERSION = 1
/** Matches the server's limit. */
export const MAX_SCENE_OBJECTS = 24

export interface SnapshotObject {
  modelId: string
  position: Vec3
  quaternion: Quat
  scale: number
  exploded: boolean
  explode: ExplodeConfig
}

export interface SceneSnapshot {
  schemaVersion: typeof SNAPSHOT_VERSION
  objects: SnapshotObject[]
}

export interface SceneLike {
  order: readonly string[]
  objects: Readonly<Record<string, SceneObjectData>>
  views: Readonly<Record<string, ModelView>>
}

const round = (n: number, digits: number) => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

const isImported = (modelId: string | undefined): boolean => !!modelId && getModel(modelId)?.source === 'gltf'

/** How many objects in the scene cannot be saved: imported models exist only in this session. */
export function countUnsavable(scene: SceneLike): number {
  return scene.order.filter((id) => isImported(scene.objects[id]?.modelId)).length
}

/** What gets saved: each model's transform and explode state. Rounded so equal scenes compare equal. */
export function captureSnapshot(scene: SceneLike): SceneSnapshot {
  const objects: SnapshotObject[] = []
  for (const id of scene.order) {
    const o = scene.objects[id]
        if (!o || o.kind !== 'model' || !o.modelId || isImported(o.modelId)) continue
    const view = scene.views[id]
    const config = view?.config ?? DEFAULT_EXPLODE
    objects.push({
      modelId: o.modelId,
      position: [round(o.position[0], 3), round(o.position[1], 3), round(o.position[2], 3)],
      quaternion: [round(o.quaternion[0], 5), round(o.quaternion[1], 5), round(o.quaternion[2], 5), round(o.quaternion[3], 5)],
      scale: round(o.scale, 4),
      exploded: view?.exploded ?? false,
      explode: { mode: config.mode, axis: config.axis, spread: round(config.spread, 2) },
    })
  }
  return { schemaVersion: SNAPSHOT_VERSION, objects }
}

export const snapshotKey = (snapshot: SceneSnapshot): string => JSON.stringify(snapshot)

export type ParsedSnapshot =
  | { ok: true; snapshot: SceneSnapshot; warnings: string[] }
  | { ok: false; error: string }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function finiteTuple(v: unknown, length: number): number[] | null {
  return Array.isArray(v) && v.length === length && v.every((x) => typeof x === 'number' && Number.isFinite(x))
    ? (v as number[])
    : null
}

const MODES: readonly ExplodeConfig['mode'][] = ['authored', 'radial', 'axial']
const AXES: readonly ExplodeConfig['axis'][] = ['x', 'y', 'z']

/**
 * Turns anything (a server payload, hand-edited data) into a safe scene.
 * Unknown models are skipped, bad values are reset, out-of-range values are clamped.
 */
export function parseSnapshot(raw: unknown): ParsedSnapshot {
  if (!isRecord(raw)) return { ok: false, error: 'it is not a saved scene.' }
  if (raw.schemaVersion !== SNAPSHOT_VERSION) {
    return { ok: false, error: `it was saved in an unsupported format (version ${String(raw.schemaVersion)}).` }
  }
  if (!Array.isArray(raw.objects)) return { ok: false, error: 'it has no list of objects.' }

  const warnings: string[] = []
  const objects: SnapshotObject[] = []
  let repaired = false
  let overflow = false

  raw.objects.forEach((item, i) => {
    if (objects.length >= MAX_SCENE_OBJECTS) {
      overflow = true
      return
    }
    if (!isRecord(item) || typeof item.modelId !== 'string') {
      warnings.push(`Skipped object ${i + 1}: it could not be read.`)
      return
    }
    const model = getModel(item.modelId)
    if (!model) {
      warnings.push(`Skipped "${item.modelId}": this version of AETHER does not have that model.`)
      return
    }

    const pos = finiteTuple(item.position, 3)
    let position: Vec3 = [0, model.restY, 0]
    if (pos) position = clampPosition([pos[0], pos[1], pos[2]])
    else repaired = true

    let quaternion: Quat = [0, 0, 0, 1]
    const q = finiteTuple(item.quaternion, 4)
    const norm = q ? Math.hypot(q[0], q[1], q[2], q[3]) : 0
    if (q && norm > 1e-6) quaternion = [q[0] / norm, q[1] / norm, q[2] / norm, q[3] / norm]
    else repaired = true

    let scale = 1
    if (typeof item.scale === 'number' && Number.isFinite(item.scale)) scale = clampScale(item.scale)
    else repaired = true

    const ex = isRecord(item.explode) ? item.explode : {}
    const explode: ExplodeConfig = {
      mode: MODES.includes(ex.mode as ExplodeConfig['mode']) ? (ex.mode as ExplodeConfig['mode']) : DEFAULT_EXPLODE.mode,
      axis: AXES.includes(ex.axis as ExplodeConfig['axis']) ? (ex.axis as ExplodeConfig['axis']) : DEFAULT_EXPLODE.axis,
      spread:
        typeof ex.spread === 'number' && Number.isFinite(ex.spread) ? clamp(ex.spread, 0.25, 2.5) : DEFAULT_EXPLODE.spread,
    }

    objects.push({ modelId: item.modelId, position, quaternion, scale, exploded: item.exploded === true, explode })
  })

  if (repaired) warnings.push('Some values in this scene were invalid and were reset to defaults.')
  if (overflow) warnings.push(`Only the first ${MAX_SCENE_OBJECTS} objects were loaded.`)
  return { ok: true, snapshot: { schemaVersion: SNAPSHOT_VERSION, objects }, warnings }
}