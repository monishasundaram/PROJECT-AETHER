import { indexModel } from '../hierarchy'
import type { LinkKind, ModelDef, PartShape, Vec3 } from '../schema'

/**
 * Attachment-point types, named after the geometry they present.
 * A spigot only goes into a bore, a flat face meets a flat face, and so on.
 */
export type PortType =
  | 'flat'
  | 'spigot'
  | 'bore'
  | 'key'
  | 'keyway'
  | 'thread_ext'
  | 'thread_int'
  | 'blade'
  | 'slot'

const COMPATIBLE: ReadonlyArray<readonly [PortType, PortType]> = [
  ['flat', 'flat'],
  ['spigot', 'bore'],
  ['key', 'keyway'],
  ['thread_ext', 'thread_int'],
  ['blade', 'slot'],
]

export const portsCompatible = (a: PortType, b: PortType): boolean =>
  COMPATIBLE.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

export const PORT_LABEL: Record<PortType, string> = {
  flat: 'flat face',
  spigot: 'cylindrical shaft',
  bore: 'bore',
  key: 'key',
  keyway: 'keyway',
  thread_ext: 'external thread',
  thread_int: 'internal thread',
  blade: 'card edge',
  slot: 'slot',
}

export interface MateDef {
  id: string
  /** The part that must already be in place. */
  base: { part: string; port: PortType }
  /** The part being installed. */
  fit: { part: string; port: PortType }
  kind: LinkKind
  /** Mating point in model space. Defaults to the installed part's assembled position. */
  at?: Vec3
  note?: string
}

export interface AssemblySpec {
  modelId: string
  /** The part that never moves: everything else is built on it. */
  anchor: string
  mates: MateDef[]
  /** Extra ordering constraints not implied by a mate: part → parts that must already be in place. */
  after?: Record<string, string[]>
}

export const distance3 = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function boundingRadius(shape: PartShape): number {
  switch (shape.type) {
    case 'box':
      return 0.5 * Math.hypot(shape.size[0], shape.size[1], shape.size[2])
    case 'cylinder':
      return Math.hypot(shape.radius, shape.height / 2)
    case 'tube':
      return Math.hypot(shape.outerRadius, shape.height / 2)
    case 'sphere':
      return shape.radius
    case 'torus':
      return shape.radius + shape.tube
    case 'asset':
      return 0.5 * Math.hypot(shape.size[0], shape.size[1], shape.size[2])
  }
}

export function maxDimension(shape: PartShape): number {
  switch (shape.type) {
    case 'box':
      return Math.max(shape.size[0], shape.size[1], shape.size[2])
    case 'cylinder':
      return Math.max(shape.radius * 2, shape.height)
    case 'tube':
      return Math.max(shape.outerRadius * 2, shape.height)
    case 'sphere':
      return shape.radius * 2
    case 'torus':
      return (shape.radius + shape.tube) * 2
    case 'asset':
      return Math.max(shape.size[0], shape.size[1], shape.size[2])
  }
}

export function matePoint(model: ModelDef, mate: MateDef): Vec3 {
  if (mate.at) return mate.at
  const fit = indexModel(model).byId.get(mate.fit.part)
  return fit && fit.kind === 'part' ? fit.position : [0, 0, 0]
}

/** Parts that must be in place before `partId` can be installed. */
export function requiresOf(spec: AssemblySpec, partId: string): string[] {
  const out = new Set<string>()
  for (const m of spec.mates) if (m.fit.part === partId) out.add(m.base.part)
  for (const id of spec.after?.[partId] ?? []) out.add(id)
  return [...out]
}

/** Parts that directly require `partId`. */
export function dependentsOf(model: ModelDef, spec: AssemblySpec, partId: string): string[] {
  return indexModel(model)
    .parts.filter((p) => requiresOf(spec, p.id).includes(partId))
    .map((p) => p.id)
}

/** A valid installation order for every non-anchor part, or null if the dependencies can't be satisfied. */
export function buildOrder(model: ModelDef, spec: AssemblySpec): string[] | null {
  const placed = new Set<string>([spec.anchor])
  const order: string[] = []
  let remaining = indexModel(model)
    .parts.map((p) => p.id)
    .filter((id) => id !== spec.anchor)

  while (remaining.length > 0) {
    const ready = remaining.filter((id) => requiresOf(spec, id).every((r) => placed.has(r)))
    if (ready.length === 0) return null
    for (const id of ready) {
      placed.add(id)
      order.push(id)
    }
    remaining = remaining.filter((id) => !placed.has(id))
  }
  return order
}