import { indexModel } from '../hierarchy'
import { quatAngle, quatFromEulerXYZ, rotateVec, type Quat } from '../quat'
import type { ModelDef, PartDef, Vec3 } from '../schema'
import {
  PORT_LABEL,
  dependentsOf,
  distance3,
  matePoint,
  maxDimension,
  portsCompatible,
  requiresOf,
  type AssemblySpec,
  type MateDef,
  type PortType,
} from './spec'
import type { AssemblyState, PartPose } from './state'

export type Tone = 'ok' | 'warn' | 'error' | 'info'
export interface Message {
  tone: Tone
  text: string
}

const partOf = (model: ModelDef, id: string): PartDef | undefined => {
  const c = indexModel(model).byId.get(id)
  return c && c.kind === 'part' ? c : undefined
}
const nameOf = (model: ModelDef, id: string) => indexModel(model).byId.get(id)?.name ?? id
const toDeg = (rad: number) => Math.round((rad * 180) / Math.PI)
const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

// ---------- ports ----------

export interface PortInstance {
  mateId: string
  part: string
  role: 'base' | 'fit'
  type: PortType
  /** Position relative to the part's assembled position. */
  offset: Vec3
  /** Position in model space when assembled. */
  at: Vec3
  /** The part on the other side of the mate. */
  peer: string
}

export function portsOf(model: ModelDef, spec: AssemblySpec, partId: string): PortInstance[] {
  const part = partOf(model, partId)
  if (!part) return []
  const out: PortInstance[] = []
  for (const mate of spec.mates) {
    const role = mate.base.part === partId ? 'base' : mate.fit.part === partId ? 'fit' : null
    if (!role) continue
    const at = matePoint(model, mate)
    out.push({
      mateId: mate.id,
      part: partId,
      role,
      type: role === 'base' ? mate.base.port : mate.fit.port,
      offset: [at[0] - part.position[0], at[1] - part.position[1], at[2] - part.position[2]],
      at,
      peer: role === 'base' ? mate.fit.part : mate.base.part,
    })
  }
  return out
}

/** Where a port currently is, given the part's pose. */
export function portPosition(pose: PartPose, port: PortInstance): Vec3 {
  const o = rotateVec(pose.delta, port.offset)
  return [pose.position[0] + o[0], pose.position[1] + o[1], pose.position[2] + o[2]]
}

// ---------- alignment ----------

export interface PlacementConfig {
  /** Base position tolerance in model units. */
  snapDistance: number
  /** Extra tolerance as a fraction of the part's largest dimension. */
  snapFraction: number
  snapAngleDeg: number
  /** How far beyond the tolerance a part still counts as "at" a seat for feedback. */
  contactMargin: number
}

export const DEFAULT_PLACEMENT: PlacementConfig = {
  snapDistance: 0.35,
  snapFraction: 0.15,
  snapAngleDeg: 30,
  contactMargin: 0.25,
}

export const positionTolerance = (part: PartDef, cfg: PlacementConfig = DEFAULT_PLACEMENT): number =>
  cfg.snapDistance + cfg.snapFraction * maxDimension(part.shape)

/**
 * Angle (radians) between the part's current orientation and its assembled one.
 * Round parts are symmetric about their axis, so only the axis direction matters.
 */
export function orientationError(part: PartDef, delta: Quat): number {
  const s = part.shape
  if (s.type === 'sphere') return 0
  if (s.type === 'box' || s.type === 'asset') return quatAngle(delta)
  const local: Vec3 = s.type === 'torus' ? [0, 0, 1] : [0, 1, 0]
  const axis = rotateVec(quatFromEulerXYZ(part.rotation ?? [0, 0, 0]), local)
  const now = rotateVec(delta, axis)
  const dot = Math.abs(axis[0] * now[0] + axis[1] * now[1] + axis[2] * now[2])
  return Math.acos(Math.min(1, dot))
}

// ---------- placement rules ----------

interface Errors {
  posError: number
  angleError: number
}

export type PlacementResult =
  | { kind: 'placed' }
  | ({ kind: 'snap' } & Errors)
  | ({ kind: 'order'; missing: string[] } & Errors)
  | ({ kind: 'misaligned' } & Errors)
  | ({ kind: 'incompatible'; port: PortType; other: string; otherPort: PortType } & Errors)
  | ({ kind: 'wrong-location'; belongsTo: string } & Errors)
  | ({ kind: 'free' } & Errors)

export type PlacementKind = PlacementResult['kind']

interface Hit {
  d: number
  mate: MateDef
  port: PortInstance
  compatible: boolean
}

/** Decides what would happen if the part were released at its current pose. Pure. */
export function evaluatePlacement(
  model: ModelDef,
  spec: AssemblySpec,
  state: Pick<AssemblyState, 'poses' | 'placed'>,
  partId: string,
  cfg: PlacementConfig = DEFAULT_PLACEMENT,
): PlacementResult {
  if (state.placed[partId]) return { kind: 'placed' }
  const part = partOf(model, partId)
  const pose = state.poses[partId]
  if (!part || !pose) return { kind: 'free', posError: Number.POSITIVE_INFINITY, angleError: 0 }

  const posError = distance3(pose.position, part.position)
  const angleError = orientationError(part, pose.delta)
  const errors: Errors = { posError, angleError }
  const tolerance = positionTolerance(part, cfg)

  if (posError <= tolerance && angleError <= (cfg.snapAngleDeg * Math.PI) / 180) {
    const missing = requiresOf(spec, partId).filter((id) => !state.placed[id])
    return missing.length > 0 ? { kind: 'order', missing, ...errors } : { kind: 'snap', ...errors }
  }

  const contact = tolerance + cfg.contactMargin
  if (posError <= contact) return { kind: 'misaligned', ...errors }

  // Not near its own seat: is it sitting at somebody else's open seat?
  const mine = portsOf(model, spec, partId).filter((p) => p.role === 'fit')
  const hits: Hit[] = []
  for (const mate of spec.mates) {
    if (mate.fit.part === partId) continue
    if (!state.placed[mate.base.part] || state.placed[mate.fit.part]) continue // not an open seat
    const at = matePoint(model, mate)
    for (const port of mine) {
      const d = distance3(portPosition(pose, port), at)
      if (d <= contact) hits.push({ d, mate, port, compatible: portsCompatible(port.type, mate.base.port) })
    }
  }
  hits.sort((a, b) => a.d - b.d)

  const fits = hits.filter((h) => h.compatible)
  if (fits.length > 0) return { kind: 'wrong-location', belongsTo: fits[0].mate.fit.part, ...errors }
  if (hits.length > 0) {
    const h = hits[0]
    return { kind: 'incompatible', port: h.port.type, other: h.mate.base.part, otherPort: h.mate.base.port, ...errors }
  }
  return { kind: 'free', ...errors }
}

export function describePlacement(result: PlacementResult, model: ModelDef, partId: string): Message | null {
  const name = nameOf(model, partId)
  switch (result.kind) {
    case 'placed':
    case 'free':
      return null
    case 'snap':
      return { tone: 'ok', text: `${name} installed.` }
    case 'order':
      return { tone: 'warn', text: `Install ${joinNames(result.missing.map((id) => nameOf(model, id)))} before the ${name}.` }
    case 'misaligned':
      return {
        tone: 'warn',
        text: `${name} is close but not aligned (${result.posError.toFixed(2)} units off, ${toDeg(result.angleError)}° rotated). Match the outline.`,
      }
    case 'incompatible':
      return {
        tone: 'error',
        text: `${name} (${PORT_LABEL[result.port]}) cannot connect to ${nameOf(model, result.other)} (${PORT_LABEL[result.otherPort]}).`,
      }
    case 'wrong-location':
      return { tone: 'error', text: `This seat is for the ${nameOf(model, result.belongsTo)}, not the ${name}.` }
  }
}

// ---------- removing parts ----------

export type DetachResult =
  | { ok: true }
  | { ok: false; reason: 'anchor' }
  | { ok: false; reason: 'dependents'; blockers: string[] }

export function checkDetach(
  model: ModelDef,
  spec: AssemblySpec,
  state: Pick<AssemblyState, 'placed'>,
  partId: string,
): DetachResult {
  if (partId === spec.anchor) return { ok: false, reason: 'anchor' }
  const blockers = dependentsOf(model, spec, partId).filter((id) => state.placed[id])
  return blockers.length > 0 ? { ok: false, reason: 'dependents', blockers } : { ok: true }
}

export function describeDetach(result: DetachResult, model: ModelDef, partId: string): Message | null {
  if (result.ok) return null
  const name = nameOf(model, partId)
  return result.reason === 'anchor'
    ? { tone: 'warn', text: `${name} is the base of the assembly and stays in place.` }
    : { tone: 'warn', text: `Remove ${joinNames(result.blockers.map((id) => nameOf(model, id)))} before taking out the ${name}.` }
}

// ---------- verification ----------

export interface AssemblyReport {
  totalParts: number
  placedParts: number
  totalMates: number
  connectedMates: number
  mates: Array<{ id: string; base: string; fit: string; kind: MateDef['kind']; connected: boolean }>
  missing: string[]
  violations: string[]
  complete: boolean
  /** placedParts / totalParts, 0..1 */
  progress: number
}

const isHome = (part: PartDef, pose: PartPose) =>
  distance3(pose.position, part.position) < 1e-6 && quatAngle(pose.delta) < 1e-6

/** Checks that every part is installed, in a legal order, at its exact seat, with every connection made. */
export function verifyAssembly(
  model: ModelDef,
  spec: AssemblySpec,
  state: { placed: Record<string, boolean>; poses?: Record<string, PartPose> },
): AssemblyReport {
  const parts = indexModel(model).parts
  const missing = parts.filter((p) => !state.placed[p.id]).map((p) => p.id)
  const violations: string[] = []

  for (const p of parts) {
    if (!state.placed[p.id]) continue
    for (const r of requiresOf(spec, p.id)) {
      if (!state.placed[r]) violations.push(`${p.name} is installed but ${nameOf(model, r)} is missing`)
    }
    const pose = state.poses?.[p.id]
    if (pose && !isHome(p, pose)) violations.push(`${p.name} is not at its seat`)
  }

  const mates = spec.mates.map((m) => ({
    id: m.id,
    base: m.base.part,
    fit: m.fit.part,
    kind: m.kind,
    connected: !!state.placed[m.base.part] && !!state.placed[m.fit.part],
  }))
  const placedParts = parts.length - missing.length

  return {
    totalParts: parts.length,
    placedParts,
    totalMates: mates.length,
    connectedMates: mates.filter((m) => m.connected).length,
    mates,
    missing,
    violations,
    complete: missing.length === 0 && violations.length === 0,
    progress: parts.length === 0 ? 0 : placedParts / parts.length,
  }
}

/** Loose parts whose requirements are all installed, i.e. what can be fitted next. */
export function nextInstallable(model: ModelDef, spec: AssemblySpec, state: Pick<AssemblyState, 'placed'>): string[] {
  return indexModel(model)
    .parts.filter((p) => !state.placed[p.id] && requiresOf(spec, p.id).every((r) => state.placed[r]))
    .map((p) => p.id)
}