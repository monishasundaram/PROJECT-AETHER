import type { Vec3 } from '../schema'

const pad = (bytes: Uint8Array, fill: number): Uint8Array => {
  const out = new Uint8Array(bytes.length + ((4 - (bytes.length % 4)) % 4)).fill(fill)
  out.set(bytes)
  return out
}

/** Builds a GLB container around raw JSON bytes (so tests can craft broken files). */
export function rawGlb(jsonBytes: Uint8Array, bin?: Uint8Array): ArrayBuffer {
  const json = pad(jsonBytes, 0x20)
  const binary = bin ? pad(bin, 0) : null
  const total = 12 + 8 + json.length + (binary ? 8 + binary.length : 0)
  const out = new ArrayBuffer(total)
  const view = new DataView(out)
  const bytes = new Uint8Array(out)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, json.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  bytes.set(json, 20)
  if (binary) {
    const at = 20 + json.length
    view.setUint32(at, binary.length, true)
    view.setUint32(at + 4, 0x004e4942, true)
    bytes.set(binary, at + 8)
  }
  return out
}

export function buildGlb(json: object | string, bin?: Uint8Array): ArrayBuffer {
  return rawGlb(new TextEncoder().encode(typeof json === 'string' ? json : JSON.stringify(json)), bin)
}

export interface TestNode {
  name?: string
  children?: number[]
  mesh?: number
  translation?: Vec3
  rotation?: [number, number, number, number]
  scale?: Vec3
  matrix?: number[]
}

export interface TestMesh {
  name?: string
  min: Vec3
  max: Vec3
  triangles?: number
  material?: string
  mode?: number
  noIndices?: boolean
}

/** A glTF JSON document with accessors that describe each mesh (no real binary data). */
export function simpleGltf(spec: {
  nodes: TestNode[]
  meshes: TestMesh[]
  roots?: number[]
  extensionsRequired?: string[]
  extra?: Record<string, unknown>
}): Record<string, unknown> {
  const accessors: unknown[] = []
  const materials: unknown[] = []
  const meshes = spec.meshes.map((m) => {
    const triangles = m.triangles ?? 12
    const position = accessors.push({ componentType: 5126, type: 'VEC3', count: triangles * 3, min: m.min, max: m.max }) - 1
    const primitive: Record<string, unknown> = { attributes: { POSITION: position }, mode: m.mode }
    if (!m.noIndices) primitive.indices = accessors.push({ componentType: 5123, type: 'SCALAR', count: triangles * 3 }) - 1
    if (m.material) primitive.material = materials.push({ name: m.material }) - 1
    return { name: m.name, primitives: [primitive] }
  })
  return {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: spec.roots ?? [0] }],
    nodes: spec.nodes,
    meshes,
    accessors,
    materials: materials.length > 0 ? materials : undefined,
    extensionsRequired: spec.extensionsRequired,
    ...spec.extra,
  }
}