import { Box3, Group, Mesh, type Object3D } from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  GLB_LIMITS,
  cleanName,
  getModel,
  mapGltfToModel,
  normalizeGltf,
  parseGlb,
  registerModel,
  unregisterModel,
  type ModelDef,
  type Vec3,
} from '@aether/engineering'
import { useSceneStore } from '../sceneStore'
import { addAsset, retireAsset } from './assetStore'
import { disposeObjects, disposeUnshared } from './disposal'

const MB = 1024 * 1024
let counter = 0

export interface ImportStats {
  parts: number
  triangles: number
  bytes: number
}

export type ImportResult =
  | { ok: true; model: ModelDef; warnings: string[]; stats: ImportStats }
  | { ok: false; errors: string[] }

export interface FileLike {
  name: string
  size: number
  arrayBuffer(): Promise<ArrayBuffer>
}

const fail = (...errors: string[]): ImportResult => ({ ok: false, errors })
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err))
const withoutExtension = (name: string) => name.replace(/\.[^.]*$/, '')
const tooBig = (bytes: number) =>
  `The file is ${(bytes / MB).toFixed(1)} MB; the limit is ${GLB_LIMITS.maxFileBytes / MB} MB. Simplify the model or reduce its textures.`

function newModelId(fileName: string): string {
  const base =
    withoutExtension(fileName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'model'
  let id: string
  do {
    id = `import:${base}-${++counter}`
  } while (getModel(id))
  return id
}

/**
 * A clean copy of what the loader built for one glTF mesh: just its geometry and material.
 * The loader also bakes the node's transform onto the first mesh it creates, and we must not inherit that,
 * because part placement is computed separately (see mapGltfToModel).
 */
function cleanTemplate(source: Object3D): Group | null {
  const group = new Group()
  source.traverse((o) => {
    const m = o as Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh) return
    group.add(new Mesh(m.geometry, m.material))
  })
  return group.children.length > 0 ? group : null
}

/** Imports a GLB held in memory: validates it, loads it, maps it onto a model, and registers both. Never throws. */
export async function importGlbBuffer(buffer: ArrayBuffer, fileName: string): Promise<ImportResult> {
  if (buffer.byteLength > GLB_LIMITS.maxFileBytes) return fail(tooBig(buffer.byteLength))

  const container = parseGlb(buffer)
  if (!container.ok) return container

  const normalized = normalizeGltf(container.value.json, container.value.bin ? container.value.bin.byteLength : null)
  if (!normalized.ok) return normalized

  const gltf = normalized.gltf
  const warnings = [...container.value.warnings]

  let loaded: GLTF
  try {
    loaded = await new GLTFLoader().parseAsync(buffer, '')
  } catch (err) {
    return fail(`The model data could not be read: ${messageOf(err)}`)
  }

  const templates = new Map<number, Group>()
  try {
    const wanted = [...new Set(gltf.nodes.map((n) => n.mesh).filter((m): m is number => m !== null))]
    for (const index of wanted) {
      const source = (await loaded.parser.getDependency('mesh', index)) as Object3D
      const template = cleanTemplate(source)
      if (template) templates.set(index, template)
      else gltf.meshes[index] = null
    }

    // The bounds stored in a file are written by the exporter and can be wrong. Use the real vertices.
    let mismatched = false
    for (const [index, template] of templates) {
      const declared = gltf.meshes[index]
      if (!declared) continue
      const box = new Box3().setFromObject(template, true)
      const finite = [...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite)
      if (box.isEmpty() || !finite) {
        gltf.meshes[index] = null
        warnings.push('A mesh with no usable vertices was skipped.')
        continue
      }
      const min: Vec3 = [box.min.x, box.min.y, box.min.z]
      const max: Vec3 = [box.max.x, box.max.y, box.max.z]
      const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-9)
      const off = Math.max(
        ...declared.min.map((v, i) => Math.abs(v - min[i])),
        ...declared.max.map((v, i) => Math.abs(v - max[i])),
      )
      if (off > extent * 0.01) mismatched = true
      gltf.meshes[index] = { ...declared, min, max }
    }
    if (mismatched) warnings.push('The bounds stored in the file did not match its geometry, so the real geometry was used.')

    const modelId = newModelId(fileName)
    const mapped = mapGltfToModel(gltf, {
      modelId,
      assetId: modelId,
      name: cleanName(withoutExtension(fileName), 'Imported model'),
      fileName,
    })
    if (!mapped.ok) {
      disposeObjects(templates.values())
      return mapped
    }
    warnings.push(...mapped.warnings)

    const kept = new Map<number, Object3D>()
    const unused: Object3D[] = []
    for (const [index, template] of templates) {
      if (mapped.usedMeshes.includes(index)) kept.set(index, template)
      else unused.push(template)
    }
    disposeUnshared(unused, kept.values())

    try {
      registerModel(mapped.model)
    } catch (err) {
      disposeObjects(kept.values())
      return fail(messageOf(err))
    }
    addAsset({ id: modelId, modelId, fileName, bytes: buffer.byteLength, templates: kept })
    return { ok: true, model: mapped.model, warnings, stats: { ...mapped.stats, bytes: buffer.byteLength } }
  } catch (err) {
    disposeObjects(templates.values())
    return fail(`The model could not be processed: ${messageOf(err)}`)
  }
}

/** Imports a file chosen by the user (anything with a name, a size and arrayBuffer()). */
export async function importGlbFile(file: FileLike): Promise<ImportResult> {
  if (!/\.glb$/i.test(file.name)) return fail('Choose a .glb file (glTF Binary). Other formats are not supported yet.')
  if (file.size > GLB_LIMITS.maxFileBytes) return fail(tooBig(file.size))
  let buffer: ArrayBuffer
  try {
    buffer = await file.arrayBuffer()
  } catch {
    return fail('The file could not be read.')
  }
  return importGlbBuffer(buffer, file.name)
}

/** Removes an imported model: its objects leave the scene, then its memory is freed once nothing on screen uses it. */
export function removeImportedModel(modelId: string): number {
  if (getModel(modelId)?.source !== 'gltf') return 0
  const store = useSceneStore.getState()
  let removed = 0
  for (const id of [...store.order]) {
    if (useSceneStore.getState().objects[id]?.modelId === modelId) {
      useSceneStore.getState().removeObject(id)
      removed++
    }
  }
  unregisterModel(modelId)
  retireAsset(modelId)
  return removed
}