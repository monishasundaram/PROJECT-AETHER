import type { AssemblyDef, PartDef, PartShape, Vec3 } from './schema'

export const asm = (
  id: string,
  name: string,
  parentId: string | null,
  fn: string,
  description: string,
): AssemblyDef => ({ kind: 'assembly', id, name, parentId, function: fn, description })

export interface PartInit {
  id: string
  name: string
  parent: string
  shape: PartShape
  /** Assembled position. */
  at: Vec3
  color: string
  /** Authored explode: [direction, distance]. */
  push: readonly [Vec3, number]
  fn: string
  about: string
  material?: string
  rot?: Vec3
  opacity?: number
}

export const part = (i: PartInit): PartDef => ({
  kind: 'part',
  id: i.id,
  name: i.name,
  parentId: i.parent,
  function: i.fn,
  description: i.about,
  material: i.material,
  shape: i.shape,
  color: i.color,
  opacity: i.opacity,
  position: i.at,
  rotation: i.rot,
  explode: { direction: i.push[0], distance: i.push[1] },
})