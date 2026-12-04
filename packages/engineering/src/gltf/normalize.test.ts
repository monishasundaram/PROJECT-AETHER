import { describe, expect, it } from 'vitest'
import { GLB_LIMITS } from './limits'
import { normalizeGltf } from './normalize'
import { simpleGltf, type TestMesh, type TestNode } from './testUtils'

const CUBE: TestMesh = { min: [-1, -1, -1], max: [1, 1, 1] }
const one = (extra: Record<string, unknown> = {}, mesh: TestMesh = CUBE, node: TestNode = { name: 'A', mesh: 0 }) =>
  simpleGltf({ nodes: [node], meshes: [mesh], extra })

const run = (json: unknown, bin: number | null = null) => normalizeGltf(json, bin)
const errorsOf = (r: ReturnType<typeof normalizeGltf>) => (r.ok ? '' : r.errors.join(' | '))
const gltfOf = (r: ReturnType<typeof normalizeGltf>) => {
  if (!r.ok) throw new Error(r.errors.join(' | '))
  return r.gltf
}

describe('normalizeGltf: accepting', () => {
  it('reads nodes, meshes, roots and triangle counts', () => {
    const g = gltfOf(run(one()))
    expect(g.roots).toEqual([0])
    expect(g.nodes[0]).toMatchObject({ name: 'A', mesh: 0, children: [] })
    expect(g.meshes[0]).toMatchObject({ triangles: 12, min: [-1, -1, -1], max: [1, 1, 1] })
  })

  it('counts triangles by drawing mode, and without an index list', () => {
    expect(gltfOf(run(one({}, { ...CUBE, triangles: 4, mode: 5 }))).meshes[0]?.triangles).toBe(10)
    expect(gltfOf(run(one({}, { ...CUBE, triangles: 4, mode: 6 }))).meshes[0]?.triangles).toBe(10)
    expect(gltfOf(run(one({}, { ...CUBE, triangles: 5, noIndices: true }))).meshes[0]?.triangles).toBe(5)
    const points = gltfOf(run(one({}, { ...CUBE, mode: 0 })))
    expect(points.meshes[0]?.triangles).toBe(0)
    expect(points.warnings.join()).toMatch(/Points and lines/)
  })

  it('accepts supported required extensions and embedded data', () => {
    expect(run(simpleGltf({ nodes: [{ mesh: 0 }], meshes: [CUBE], extensionsRequired: ['KHR_materials_unlit'] })).ok).toBe(true)
    const embedded = one({ buffers: [{ uri: 'data:application/octet-stream;base64,AAAA', byteLength: 3 }] })
    expect(run(embedded).ok).toBe(true)
  })

  it('uses the matrix when given, otherwise translation rotation scale', () => {
    const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1]
    expect(gltfOf(run(one({}, CUBE, { mesh: 0, matrix: m }))).nodes[0].local.slice(12, 15)).toEqual([5, 6, 7])
    expect(gltfOf(run(one({}, CUBE, { mesh: 0, translation: [1, 2, 3] }))).nodes[0].local.slice(12, 15)).toEqual([1, 2, 3])
  })

  it('normalises a quaternion that is not unit length', () => {
    const local = gltfOf(run(one({}, CUBE, { mesh: 0, rotation: [0, 0, 0, 2] }))).nodes[0].local
    expect(local[0]).toBeCloseTo(1, 9)
    expect(local[5]).toBeCloseTo(1, 9)
  })

  it('finds the roots itself when the file has no scene', () => {
    const json = simpleGltf({ nodes: [{ children: [1] }, { mesh: 0 }], meshes: [CUBE], extra: { scenes: [], scene: undefined } })
    expect(gltfOf(run(json)).roots).toEqual([0])
  })

  it('notes things that are ignored', () => {
    const g = gltfOf(run(one({ animations: [{}], extensions: { KHR_lights_punctual: {} } })))
    expect(g.warnings.join()).toMatch(/Animations/)
    expect(g.warnings.join()).toMatch(/Lights/)
  })
})

describe('normalizeGltf: rejecting', () => {
  it('rejects things that are not glTF 2', () => {
    expect(errorsOf(run(null))).toMatch(/not a JSON object/)
    expect(errorsOf(run({ asset: { version: '1.0' } }))).toMatch(/version 2/)
  })

  it('rejects required extensions it cannot load, naming them', () => {
    const draco = simpleGltf({ nodes: [{ mesh: 0 }], meshes: [CUBE], extensionsRequired: ['KHR_draco_mesh_compression'] })
    expect(errorsOf(run(draco))).toMatch(/Draco/)
    const other = simpleGltf({ nodes: [{ mesh: 0 }], meshes: [CUBE], extensionsRequired: ['VENDOR_special'] })
    expect(errorsOf(run(other))).toMatch(/VENDOR_special/)
  })

  it('rejects skeletons', () => {
    expect(errorsOf(run(one({ skins: [{}] })))).toMatch(/skeleton/)
    expect(errorsOf(run(one({}, CUBE, { mesh: 0, ...({ skin: 0 } as object) })))).toMatch(/skeleton/)
  })

  it('rejects references to external files', () => {
    expect(errorsOf(run(one({ buffers: [{ uri: 'model.bin', byteLength: 10 }] })))).toMatch(/external file/)
    expect(errorsOf(run(one({ images: [{ uri: 'https://example.com/a.png' }] })))).toMatch(/external file/)
  })

  it('checks the binary block against what the file declares', () => {
    const json = one({ buffers: [{ byteLength: 100 }] })
    expect(errorsOf(run(json, 8))).toMatch(/incomplete/)
    expect(errorsOf(run(json, null))).toMatch(/no binary data/)
    expect(run(json, 100).ok).toBe(true)
  })

  it('rejects bad references and bad transforms', () => {
    expect(errorsOf(run(one({}, CUBE, { mesh: 9 })))).toMatch(/mesh that does not exist/)
    expect(errorsOf(run(one({}, CUBE, { mesh: 0, children: [5] })))).toMatch(/child that does not exist/)
    expect(errorsOf(run(one({}, CUBE, { mesh: 0, rotation: [0, 0, 0, 0] })))).toMatch(/invalid transform/)
    expect(errorsOf(run(one({}, CUBE, { mesh: 0, matrix: [1, 2, 3] })))).toMatch(/invalid matrix/)
  })

  it('rejects quantized positions and missing bounds', () => {
    const quantized = one()
    ;(quantized.accessors as Array<Record<string, unknown>>)[0].componentType = 5122
    expect(errorsOf(run(quantized))).toMatch(/32-bit floats/)

    const noBounds = one()
    delete (noBounds.accessors as Array<Record<string, unknown>>)[0].min
    expect(errorsOf(run(noBounds))).toMatch(/bounds/)
  })

  it('rejects loops, shared children and absurdly deep hierarchies', () => {
    const loop = simpleGltf({ nodes: [{ children: [1] }, { children: [0], mesh: 0 }], meshes: [CUBE] })
    expect(errorsOf(run(loop))).toMatch(/loop/)

    const shared = simpleGltf({ nodes: [{ children: [2] }, { children: [2] }, { mesh: 0 }], meshes: [CUBE], roots: [0, 1] })
    expect(errorsOf(run(shared))).toMatch(/more than one place/)

    const depth = GLB_LIMITS.maxDepth + 8
    const chain = Array.from({ length: depth }, (_, i) => ({ children: i < depth - 1 ? [i + 1] : [] }))
    expect(errorsOf(run(simpleGltf({ nodes: chain, meshes: [CUBE] })))).toMatch(/deeper/)
  })

  it('rejects files with too many nodes', () => {
    const nodes = Array.from({ length: GLB_LIMITS.maxNodes + 1 }, () => ({}))
    expect(errorsOf(run(simpleGltf({ nodes, meshes: [CUBE] })))).toMatch(/2001 nodes/)
  })

  it('reports each problem once and caps the list', () => {
    const nodes = Array.from({ length: 30 }, (_, i) => ({ mesh: 100 + i }))
    const r = run(simpleGltf({ nodes, meshes: [CUBE], roots: nodes.map((_, i) => i) }))
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors.length).toBeLessThanOrEqual(7)
    expect(r.errors.at(-1)).toMatch(/more problems/)
  })
})