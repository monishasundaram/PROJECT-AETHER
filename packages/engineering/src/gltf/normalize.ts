import type { Quat } from '../quat'
import type { Vec3 } from '../schema'
import { GLB_LIMITS } from './limits'
import { IDENTITY, compose } from './matrix'

/** Extensions AETHER can load. Anything else listed as "required" is rejected. */
export const SUPPORTED_EXTENSIONS: ReadonlySet<string> = new Set([
  'KHR_materials_unlit',
  'KHR_materials_emissive_strength',
  'KHR_materials_clearcoat',
  'KHR_materials_ior',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_volume',
  'KHR_materials_sheen',
  'KHR_texture_transform',
  'KHR_lights_punctual',
  'KHR_mesh_quantization',
])

const NEEDS_DECODER: Record<string, string> = {
  KHR_draco_mesh_compression: 'Draco mesh compression',
  EXT_meshopt_compression: 'Meshopt compression',
  KHR_texture_basisu: 'KTX2 textures',
}

export interface GltfPrimitive {
  min: Vec3
  max: Vec3
  triangles: number
  materialName: string | null
}

export interface GltfMesh {
  name: string | null
  primitives: GltfPrimitive[]
  min: Vec3
  max: Vec3
  triangles: number
  materialNames: string[]
}

export interface GltfNode {
  name: string | null
  children: number[]
  mesh: number | null
  /** Local transform, 16 numbers, column-major. */
  local: number[]
}

/** The parts of a glTF file AETHER needs, checked and cleaned. */
export interface NormalizedGltf {
  nodes: GltfNode[]
  /** Indexed like the file's meshes. */
  meshes: Array<GltfMesh | null>
  roots: number[]
  warnings: string[]
}

export type NormalizeResult = { ok: true; gltf: NormalizedGltf } | { ok: false; errors: string[] }

const MAX_REPORTED = 6

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const nameOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const numArray = (v: unknown, n: number): number[] | null =>
  Array.isArray(v) && v.length === n && v.every(isNum) ? (v as number[]) : null
const clip = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s)

function parseMesh(
  raw: unknown,
  index: number,
  accessors: unknown[],
  materials: unknown[],
  errors: string[],
  warnings: Set<string>,
): GltfMesh | null {
  const label = `Mesh ${index + 1}`
  if (!isRecord(raw)) {
    errors.push(`${label} is not valid.`)
    return null
  }
  const rawPrimitives = asArray(raw.primitives)
  if (rawPrimitives.length === 0) {
    errors.push(`${label} has no primitives.`)
    return null
  }

  const primitives: GltfPrimitive[] = []
  let valid = true
  rawPrimitives.forEach((rp, pi) => {
    const where = `${label}, primitive ${pi + 1}`
    if (!isRecord(rp) || !isRecord(rp.attributes)) {
      errors.push(`${where}: it has no vertex data.`)
      valid = false
      return
    }
    const positionIndex = rp.attributes.POSITION
    const position = isInt(positionIndex) ? accessors[positionIndex] : undefined
    if (!isRecord(position)) {
      errors.push(`${where}: it has no vertex positions.`)
      valid = false
      return
    }
    if (position.componentType !== 5126 || position.type !== 'VEC3') {
      errors.push(`${where}: positions are not 32-bit floats (quantized meshes are not supported).`)
      valid = false
      return
    }
    const min = numArray(position.min, 3)
    const max = numArray(position.max, 3)
    if (!min || !max || min.some((v, i) => v > max[i])) {
      errors.push(`${where}: the position bounds are missing or invalid.`)
      valid = false
      return
    }
    const vertexCount = isInt(position.count) && position.count >= 0 ? position.count : null
    if (vertexCount === null) {
      errors.push(`${where}: the vertex count is invalid.`)
      valid = false
      return
    }

    let count = vertexCount
    if (rp.indices !== undefined) {
      const ia = isInt(rp.indices) ? accessors[rp.indices] : undefined
      if (!isRecord(ia) || !isInt(ia.count) || ia.count < 0) {
        errors.push(`${where}: the index data is invalid.`)
        valid = false
        return
      }
      count = ia.count
    }

    const mode = rp.mode === undefined ? 4 : rp.mode
    if (!isInt(mode) || mode < 0 || mode > 6) {
      errors.push(`${where}: the drawing mode is invalid.`)
      valid = false
      return
    }
    if (mode < 4) warnings.add('Points and lines in the file are not supported and may not display correctly.')
    const triangles = mode === 4 ? Math.floor(count / 3) : mode >= 5 ? Math.max(0, count - 2) : 0

    const material = isInt(rp.material) ? materials[rp.material] : undefined
    primitives.push({
      min: min as Vec3,
      max: max as Vec3,
      triangles,
      materialName: isRecord(material) ? nameOf(material.name) : null,
    })
  })
  if (!valid) return null

  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of primitives) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p.min[i])
      max[i] = Math.max(max[i], p.max[i])
    }
  }
  const names = [...new Set(primitives.map((p) => p.materialName).filter((n): n is string => n !== null))]
  return {
    name: nameOf(raw.name),
    primitives,
    min,
    max,
    triangles: primitives.reduce((sum, p) => sum + p.triangles, 0),
    materialNames: names,
  }
}

/**
 * Checks the parsed glTF JSON and keeps what AETHER needs.
 * `binBytes` is the size of the GLB's binary block, or null if there is none. Never throws.
 */
export function normalizeGltf(json: unknown, binBytes: number | null = null): NormalizeResult {
  const errors: string[] = []
  const warnings = new Set<string>()

  if (!isRecord(json)) return { ok: false, errors: ['The model description is not a JSON object.'] }

  const asset = isRecord(json.asset) ? json.asset : null
  if (!asset || typeof asset.version !== 'string' || !asset.version.startsWith('2')) {
    errors.push('Unsupported glTF version (version 2 is required).')
  }

  const required = asArray(json.extensionsRequired).filter((e): e is string => typeof e === 'string')
  const unsupported = required.filter((e) => !SUPPORTED_EXTENSIONS.has(e))
  if (unsupported.length > 0) {
    const names = unsupported.map((e) => (NEEDS_DECODER[e] ? `${NEEDS_DECODER[e]} (${e})` : e))
    errors.push(`This model needs features AETHER cannot load yet: ${names.join(', ')}. Re-export it without compression or extensions.`)
  }
  for (const e of asArray(json.extensionsUsed)) {
    if (typeof e === 'string' && NEEDS_DECODER[e] && !required.includes(e)) {
      warnings.add(`The file mentions ${NEEDS_DECODER[e]}, which AETHER cannot decode. Parts using it may not load.`)
    }
  }
  if (asArray(json.skins).length > 0) {
    errors.push('This model uses skeletons (skinning), which AETHER does not support. Export it without an armature.')
  }
  if (asArray(json.animations).length > 0) warnings.add('Animations in the file are ignored.')

  for (const [label, list] of [['buffer', json.buffers], ['image', json.images]] as const) {
    asArray(list).forEach((item, i) => {
      if (isRecord(item) && typeof item.uri === 'string' && !item.uri.startsWith('data:')) {
        errors.push(`The ${label} ${i + 1} refers to an external file ("${clip(item.uri)}"). Export a single self-contained .glb.`)
      }
    })
  }
  const buffer0 = asArray(json.buffers)[0]
  if (isRecord(buffer0) && buffer0.uri === undefined) {
    if (binBytes === null) errors.push('The model has no binary data block.')
    else if (isInt(buffer0.byteLength) && buffer0.byteLength > binBytes) {
      errors.push('The model data is incomplete (the binary block is smaller than declared).')
    }
  }

  const rawNodes = asArray(json.nodes)
  if (rawNodes.length > GLB_LIMITS.maxNodes) {
    errors.push(`The model has ${rawNodes.length} nodes; the limit is ${GLB_LIMITS.maxNodes}.`)
    return { ok: false, errors: finish(errors) }
  }

  const accessors = asArray(json.accessors)
  const materials = asArray(json.materials)
  const rawMeshes = asArray(json.meshes)
  const meshes = rawMeshes.map((m, i) => parseMesh(m, i, accessors, materials, errors, warnings))

  const nodes: GltfNode[] = rawNodes.map((rn, i) => {
    const empty: GltfNode = { name: null, children: [], mesh: null, local: [...IDENTITY] }
    if (!isRecord(rn)) {
      errors.push(`Node ${i + 1} is not valid.`)
      return empty
    }
    if (rn.skin !== undefined) errors.push(`Node ${i + 1} uses a skeleton, which is not supported.`)
    if (isRecord(rn.extensions) && 'EXT_mesh_gpu_instancing' in rn.extensions) {
      warnings.add('GPU instancing is not supported: instanced copies are not shown.')
    }

    const children: number[] = []
    for (const c of asArray(rn.children)) {
      if (isInt(c) && c >= 0 && c < rawNodes.length && c !== i) children.push(c)
      else errors.push(`Node ${i + 1} refers to a child that does not exist.`)
    }

    let mesh: number | null = null
    if (rn.mesh !== undefined) {
      if (isInt(rn.mesh) && rn.mesh >= 0 && rn.mesh < rawMeshes.length) mesh = rn.mesh
      else errors.push(`Node ${i + 1} refers to a mesh that does not exist.`)
    }

    let local: number[] = [...IDENTITY]
    if (rn.matrix !== undefined) {
      const m = numArray(rn.matrix, 16)
      if (m) local = m
      else errors.push(`Node ${i + 1} has an invalid matrix.`)
    } else {
      const t = rn.translation === undefined ? [0, 0, 0] : numArray(rn.translation, 3)
      const r = rn.rotation === undefined ? [0, 0, 0, 1] : numArray(rn.rotation, 4)
      const s = rn.scale === undefined ? [1, 1, 1] : numArray(rn.scale, 3)
      const length = r ? Math.hypot(r[0], r[1], r[2], r[3]) : 0
      if (!t || !r || !s || length < 1e-9) {
        errors.push(`Node ${i + 1} has an invalid transform.`)
      } else {
        const q: Quat = [r[0] / length, r[1] / length, r[2] / length, r[3] / length]
        local = compose(t as Vec3, q, s as Vec3)
      }
    }
    return { name: nameOf(rn.name), children, mesh, local }
  })

  const scenes = asArray(json.scenes)
  let roots: number[] = []
  if (scenes.length > 0) {
    const sceneIndex = json.scene === undefined ? 0 : json.scene
    const scene = isInt(sceneIndex) ? scenes[sceneIndex] : undefined
    if (!isRecord(scene)) {
      errors.push('The default scene is missing.')
    } else {
      for (const n of asArray(scene.nodes)) {
        if (isInt(n) && n >= 0 && n < nodes.length) roots.push(n)
        else errors.push('The scene refers to a node that does not exist.')
      }
    }
  } else {
    const childSet = new Set(nodes.flatMap((n) => n.children))
    roots = nodes.map((_, i) => i).filter((i) => !childSet.has(i))
  }

  // The nodes must form a tree: no loops, no node with two parents, not absurdly deep.
  const seen = new Set<number>()
  const visit = (i: number, depth: number, stack: Set<number>): void => {
    if (depth > GLB_LIMITS.maxDepth) {
      errors.push(`The model hierarchy is deeper than ${GLB_LIMITS.maxDepth} levels.`)
      return
    }
    if (stack.has(i)) {
      errors.push('The model hierarchy contains a loop.')
      return
    }
    if (seen.has(i)) {
      errors.push('A node is used in more than one place in the hierarchy, which is not supported.')
      return
    }
    seen.add(i)
    stack.add(i)
    for (const c of nodes[i].children) visit(c, depth + 1, stack)
    stack.delete(i)
  }
  for (const r of roots) visit(r, 0, new Set())

  if (errors.length > 0) return { ok: false, errors: finish(errors) }
  if (isRecord(json.extensions) && 'KHR_lights_punctual' in json.extensions) warnings.add('Lights in the file are ignored.')
  return { ok: true, gltf: { nodes, meshes, roots, warnings: [...warnings] } }
}

function finish(errors: string[]): string[] {
  const unique = [...new Set(errors)]
  const shown = unique.slice(0, MAX_REPORTED)
  if (unique.length > MAX_REPORTED) shown.push(`…and ${unique.length - MAX_REPORTED} more problems.`)
  return shown
}