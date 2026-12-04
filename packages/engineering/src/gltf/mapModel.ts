import { asm, part } from '../builders'
import type { ComponentDef, ModelDef, Vec3 } from '../schema'
import { GLB_LIMITS, TARGET_MODEL_SIZE } from './limits'
import { IDENTITY, decompose, eulerXYZFromRotation, multiply, transformPoint, type Mat4 } from './matrix'
import type { GltfMesh, NormalizedGltf } from './normalize'

export interface MapOptions {
  modelId: string
  /** Key under which the loaded file's meshes are stored by the renderer. */
  assetId: string
  /** Display name for the model. */
  name: string
  fileName: string
}

export interface MapStats {
  parts: number
  triangles: number
}

export type MapResult =
  | { ok: true; model: ModelDef; usedMeshes: number[]; stats: MapStats; warnings: string[] }
  | { ok: false; errors: string[] }

/** A display-safe name: control characters removed, whitespace collapsed, at most 60 characters. */
export function cleanName(raw: unknown, fallback: string): string {
  const text = typeof raw === 'string' ? raw : ''
  const printable = Array.from(text)
    .map((ch) => {
      const code = ch.charCodeAt(0)
      return code < 32 || code === 127 ? ' ' : ch
    })
    .join('')
  return printable.replace(/\s+/g, ' ').trim().slice(0, 60) || fallback
}

interface RawPart {
  id: string
  name: string
  meshIndex: number
  mesh: GltfMesh
  world: number[]
  localCenter: Vec3
  worldCenter: Vec3
  worldMin: Vec3
  worldMax: Vec3
}

type Built = { kind: 'part'; part: RawPart } | { kind: 'assembly'; id: string; name: string; children: Built[] }

const countParts = (b: Built): number => (b.kind === 'part' ? 1 : b.children.reduce((n, c) => n + countParts(c), 0))

/** Turns a checked glTF file into a model: hierarchy, normalised positions, and explode directions. */
export function mapGltfToModel(gltf: NormalizedGltf, options: MapOptions): MapResult {
  const warnings = [...gltf.warnings]
  const rootName = cleanName(options.name, 'Imported model')
  const fileName = cleanName(options.fileName, 'file')

  const makePart = (nodeIndex: number, world: Mat4, id: string, name: string): RawPart | null => {
    const meshIndex = gltf.nodes[nodeIndex].mesh
    if (meshIndex === null) return null
    const mesh = gltf.meshes[meshIndex]
    if (!mesh) return null
    if (mesh.triangles === 0) {
      warnings.push(`Skipped "${name}": its mesh has no triangles.`)
      return null
    }
    if (decompose(world).scale.some((v) => Math.abs(v) < 1e-9)) {
      warnings.push(`Skipped "${name}": its scale is zero.`)
      return null
    }

    const localCenter: Vec3 = [
      (mesh.min[0] + mesh.max[0]) / 2,
      (mesh.min[1] + mesh.max[1]) / 2,
      (mesh.min[2] + mesh.max[2]) / 2,
    ]
    const min: Vec3 = [Infinity, Infinity, Infinity]
    const max: Vec3 = [-Infinity, -Infinity, -Infinity]
    for (let corner = 0; corner < 8; corner++) {
      const p = transformPoint(world, [
        corner & 1 ? mesh.max[0] : mesh.min[0],
        corner & 2 ? mesh.max[1] : mesh.min[1],
        corner & 4 ? mesh.max[2] : mesh.min[2],
      ])
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], p[i])
        max[i] = Math.max(max[i], p[i])
      }
    }
    if (![...min, ...max].every(Number.isFinite)) {
      warnings.push(`Skipped "${name}": its position is not a valid number.`)
      return null
    }
    return { id, name, meshIndex, mesh, world: [...world], localCenter, worldCenter: transformPoint(world, localCenter), worldMin: min, worldMax: max }
  }

  const build = (nodeIndex: number, parentWorld: Mat4): Built | null => {
    const node = gltf.nodes[nodeIndex]
    const world = multiply(parentWorld, node.local)
    const name = cleanName(node.name, node.mesh !== null && node.children.length === 0 ? `Part ${nodeIndex + 1}` : `Group ${nodeIndex + 1}`)

    const children: Built[] = []
    for (const c of node.children) {
      const b = build(c, world)
      if (b) children.push(b)
    }
    if (children.length === 0) {
      const own = makePart(nodeIndex, world, `n${nodeIndex}`, name)
      return own ? { kind: 'part', part: own } : null
    }
    const own = makePart(nodeIndex, world, `n${nodeIndex}m`, `${name} (mesh)`)
    return { kind: 'assembly', id: `n${nodeIndex}`, name, children: own ? [{ kind: 'part', part: own }, ...children] : children }
  }

  const top: Built[] = []
  for (const r of gltf.roots) {
    const b = build(r, IDENTITY)
    if (b) top.push(b)
  }

  const all: RawPart[] = []
  const collect = (b: Built): void => {
    if (b.kind === 'part') all.push(b.part)
    else b.children.forEach(collect)
  }
  top.forEach(collect)

  if (all.length === 0) return { ok: false, errors: ['The file contains no visible meshes.'] }
  if (all.length > GLB_LIMITS.maxParts) {
    return {
      ok: false,
      errors: [`The model has ${all.length} separate parts; the limit is ${GLB_LIMITS.maxParts}. Merge small meshes in your modelling tool.`],
    }
  }
  const triangles = all.reduce((sum, p) => sum + p.mesh.triangles, 0)
  if (triangles > GLB_LIMITS.maxTriangles) {
    return {
      ok: false,
      errors: [`The model has ${triangles.toLocaleString('en-US')} triangles; the limit is ${GLB_LIMITS.maxTriangles.toLocaleString('en-US')}. Simplify or decimate it first.`],
    }
  }

  // Normalise: centre on the origin and scale the largest side to a standard size.
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of all) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p.worldMin[i])
      max[i] = Math.max(max[i], p.worldMax[i])
    }
  }
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const largest = Math.max(size[0], size[1], size[2])
  if (!(largest > 1e-9) || !Number.isFinite(largest)) return { ok: false, errors: ['The model has no size (it is flat or empty).'] }
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const s = TARGET_MODEL_SIZE / largest
  const diagonal = Math.hypot(size[0], size[1], size[2]) * s

  const positions = new Map<string, Vec3>()
  for (const p of all) {
    positions.set(p.id, [(p.worldCenter[0] - center[0]) * s, (p.worldCenter[1] - center[1]) * s, (p.worldCenter[2] - center[2]) * s])
  }
  const maxDistance = Math.max(...[...positions.values()].map((v) => Math.hypot(v[0], v[1], v[2])))

  const components: ComponentDef[] = [
    asm('root', rootName, null, 'Top-level grouping of the imported file.', `Imported from ${fileName}.`),
  ]
  let centred = 0

  const makePartDef = (p: RawPart, parentId: string): ComponentDef => {
    const position = positions.get(p.id) as Vec3
    const d = Math.hypot(position[0], position[1], position[2])
    let direction: Vec3
    if (d > 1e-6) direction = [position[0] / d, position[1] / d, position[2] / d]
    else {
      const angle = centred++ * 2.399963 // parts at the centre fan out instead of piling up
      direction = [Math.cos(angle) * 0.35, 1, Math.sin(angle) * 0.35]
    }
    const distance = diagonal * 0.5 * (0.35 + 0.65 * (maxDistance > 0 ? d / maxDistance : 0))

    const decomposed = decompose(p.world)
    const tri = p.mesh.triangles
    return part({
      id: p.id,
      name: p.name,
      parent: parentId,
      shape: {
        type: 'asset',
        assetId: options.assetId,
        meshIndex: p.meshIndex,
        center: p.localCenter,
        scale: [decomposed.scale[0] * s, decomposed.scale[1] * s, decomposed.scale[2] * s],
        size: [(p.worldMax[0] - p.worldMin[0]) * s, (p.worldMax[1] - p.worldMin[1]) * s, (p.worldMax[2] - p.worldMin[2]) * s],
      },
      at: position,
      rot: eulerXYZFromRotation(decomposed.rotation),
      color: '#94a3b8',
      push: [direction, distance],
      fn: 'Not specified in the imported file.',
      about: `Imported mesh${p.mesh.name ? ` "${cleanName(p.mesh.name, '')}"` : ''} with ${tri} triangle${tri === 1 ? '' : 's'}.`,
      material: p.mesh.materialNames.length > 0 ? `Material in file: ${p.mesh.materialNames.slice(0, 3).join(', ')}` : undefined,
    })
  }

  const emit = (b: Built, parentId: string): void => {
    if (b.kind === 'part') {
      components.push(makePartDef(b.part, parentId))
      return
    }
    const n = countParts(b)
    components.push(asm(b.id, b.name, parentId, 'Grouping node in the imported file.', `Groups ${n} part${n === 1 ? '' : 's'}.`))
    b.children.forEach((c) => emit(c, b.id))
  }
  top.forEach((b) => emit(b, 'root'))

  const model: ModelDef = {
    id: options.modelId,
    name: rootName,
    category: 'Imported',
    description: `Imported from ${fileName}: ${all.length} part${all.length === 1 ? '' : 's'}, ${triangles} triangles. Names and structure come from the file.`,
    source: 'gltf',
    dataQuality: 'imported',
    restY: Math.max((size[1] * s) / 2, 0.05),
    components,
    links: [],
  }
  return {
    ok: true,
    model,
    usedMeshes: [...new Set(all.map((p) => p.meshIndex))].sort((a, b) => a - b),
    stats: { parts: all.length, triangles },
    warnings,
  }
}