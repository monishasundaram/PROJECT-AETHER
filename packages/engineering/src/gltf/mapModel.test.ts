import { describe, expect, it } from 'vitest'
import { computeExplodeLayout, DEFAULT_EXPLODE, partPosition } from '../explode'
import { indexModel } from '../hierarchy'
import type { ModelDef } from '../schema'
import { validateModel } from '../validate'
import { GLB_LIMITS } from './limits'
import { cleanName, mapGltfToModel, type MapOptions } from './mapModel'
import { normalizeGltf } from './normalize'
import { simpleGltf } from './testUtils'

const OPTIONS: MapOptions = { modelId: 'import:test', assetId: 'asset-1', name: 'Test model', fileName: 'test.glb' }
type Spec = Parameters<typeof simpleGltf>[0]

function map(spec: Spec) {
  const n = normalizeGltf(simpleGltf(spec), null)
  if (!n.ok) throw new Error(`normalize failed: ${n.errors.join(' | ')}`)
  return mapGltfToModel(n.gltf, OPTIONS)
}
function mapOk(spec: Spec) {
  const r = map(spec)
  if (!r.ok) throw new Error(`map failed: ${r.errors.join(' | ')}`)
  return r
}
const partsOf = (m: ModelDef) => indexModel(m).parts
const errorsOf = (r: ReturnType<typeof map>) => (r.ok ? '' : r.errors.join(' | '))

const UNIT = { min: [-1, -1, -1] as [number, number, number], max: [1, 1, 1] as [number, number, number] }
const ENGINE: Spec = {
  nodes: [
    { name: 'Engine', children: [1, 2] },
    { name: 'Block', mesh: 0 },
    { name: 'Piston', mesh: 1, translation: [0, 2, 0] },
  ],
  meshes: [
    { ...UNIT, triangles: 12, material: 'Steel' },
    { min: [-0.25, -0.5, -0.25], max: [0.25, 0.5, 0.25], triangles: 100 },
  ],
}
const S = 3 / 3.5 // the engine is 3.5 units tall, so it is scaled to 3

describe('mapGltfToModel: structure', () => {
  it('builds the hierarchy from the node tree', () => {
    const { model } = mapOk(ENGINE)
    expect(model.components.map((c) => [c.id, c.parentId, c.kind, c.name])).toEqual([
      ['root', null, 'assembly', 'Test model'],
      ['n0', 'root', 'assembly', 'Engine'],
      ['n1', 'n0', 'part', 'Block'],
      ['n2', 'n0', 'part', 'Piston'],
    ])
  })

  it('is a valid model, labelled as imported, with no invented links', () => {
    const { model } = mapOk(ENGINE)
    expect(validateModel(model)).toEqual([])
    expect(model).toMatchObject({ id: 'import:test', source: 'gltf', dataQuality: 'imported', category: 'Imported', links: [] })
  })

  it('gives a node with both a mesh and children an assembly plus a "(mesh)" part', () => {
    const { model } = mapOk({
      nodes: [{ name: 'Housing', mesh: 0, children: [1] }, { name: 'Cap', mesh: 1 }],
      meshes: [UNIT, { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] }],
    })
    expect(model.components.map((c) => [c.id, c.name])).toEqual([
      ['root', 'Test model'],
      ['n0', 'Housing'],
      ['n0m', 'Housing (mesh)'],
      ['n1', 'Cap'],
    ])
  })

  it('drops empty nodes and groups that end up with nothing in them', () => {
    const { model } = mapOk({
      nodes: [{ name: 'Empty' }, { name: 'Group', children: [2] }, { name: 'Marker' }, { name: 'Real', mesh: 0 }],
      meshes: [UNIT],
      roots: [0, 1, 3],
    })
    expect(model.components.map((c) => c.id)).toEqual(['root', 'n3'])
  })

  it('reports the same mesh used twice as two parts', () => {
    const r = mapOk({
      nodes: [{ name: 'A', mesh: 0 }, { name: 'B', mesh: 0, translation: [3, 0, 0] }],
      meshes: [UNIT],
      roots: [0, 1],
    })
    expect(r.stats).toEqual({ parts: 2, triangles: 24 })
    expect(r.usedMeshes).toEqual([0])
  })

  it('reports statistics and used meshes', () => {
    const r = mapOk(ENGINE)
    expect(r.stats).toEqual({ parts: 2, triangles: 112 })
    expect(r.usedMeshes).toEqual([0, 1])
  })
})

describe('mapGltfToModel: geometry', () => {
  it('scales the largest side to 3 units, centres the model, and rests it on the floor', () => {
    const { model } = mapOk(ENGINE)
    expect(model.restY).toBeCloseTo(1.5, 6)
    const [block, piston] = partsOf(model)
    expect(block.position[1]).toBeCloseTo(-0.75 * S, 6)
    expect(piston.position[1]).toBeCloseTo(1.25 * S, 6)
    expect(block.position[0]).toBeCloseTo(0, 9)

    if (block.shape.type !== 'asset' || piston.shape.type !== 'asset') throw new Error('expected asset shapes')
    expect(block.shape).toMatchObject({ assetId: 'asset-1', meshIndex: 0, center: [0, 0, 0] })
    block.shape.scale.forEach((v) => expect(v).toBeCloseTo(S, 6))
    const bottom = block.position[1] - block.shape.size[1] / 2
    const top = piston.position[1] + piston.shape.size[1] / 2
    expect(top - bottom).toBeCloseTo(3, 6)
  })

  it('keeps rotation and mirrored scale', () => {
    const { model } = mapOk({
      nodes: [{ mesh: 0, rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [-1, 1, 1] }],
      meshes: [UNIT],
    })
    const [p] = partsOf(model)
    expect(p.rotation?.[2]).toBeCloseTo(Math.PI / 2, 6)
    expect(p.rotation?.[0]).toBeCloseTo(0, 6)
    if (p.shape.type !== 'asset') throw new Error('expected an asset shape')
    expect(p.shape.scale[0]).toBeCloseTo(-1.5, 6)
    expect(p.shape.scale[1]).toBeCloseTo(1.5, 6)
  })

  it('positions a part by its bounding-box centre, even when the mesh is authored far from its origin', () => {
    const { model } = mapOk({
      nodes: [{ name: 'Far', mesh: 0 }, { name: 'Near', mesh: 1 }],
      meshes: [{ min: [9, 0, 0], max: [11, 2, 2] }, { min: [-1, 0, 0], max: [1, 2, 2] }],
      roots: [0, 1],
    })
    const [far, near] = partsOf(model)
    expect(far.position[0]).toBeGreaterThan(near.position[0])
    if (far.shape.type !== 'asset') throw new Error('expected an asset shape')
    expect(far.shape.center).toEqual([10, 1, 1])
  })
})

describe('mapGltfToModel: explode', () => {
  it('is valid in every mode and restores the assembly exactly', () => {
    const { model } = mapOk(ENGINE)
    for (const mode of ['authored', 'radial', 'axial'] as const) {
      const layout = computeExplodeLayout(model, { ...DEFAULT_EXPLODE, mode })
      for (const p of partsOf(model)) {
        expect(partPosition(p, layout[p.id], 0)).toEqual(p.position)
        expect(layout[p.id].every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('pushes parts away from the centre, outer parts further', () => {
    const { model } = mapOk(ENGINE)
    const [block, piston] = partsOf(model)
    const layout = computeExplodeLayout(model, DEFAULT_EXPLODE)
    expect(layout[piston.id][1]).toBeGreaterThan(0)
    expect(layout[block.id][1]).toBeLessThan(0)
    expect(Math.abs(layout[piston.id][1])).toBeGreaterThan(Math.abs(layout[block.id][1]))
  })

  it('still moves a single part that sits exactly at the centre', () => {
    const { model } = mapOk({ nodes: [{ mesh: 0 }], meshes: [UNIT] })
    const [p] = partsOf(model)
    const layout = computeExplodeLayout(model, DEFAULT_EXPLODE)
    expect(layout[p.id].every(Number.isFinite)).toBe(true)
    expect(layout[p.id][1]).toBeGreaterThan(0)
  })
})

describe('mapGltfToModel: honest metadata', () => {
  it('states what the file does not say, and uses what it does', () => {
    const { model } = mapOk(ENGINE)
    const [block, piston] = partsOf(model)
    expect(block.function).toBe('Not specified in the imported file.')
    expect(block.material).toBe('Material in file: Steel')
    expect(block.description).toContain('12 triangles')
    expect(piston.material).toBeUndefined()
    expect(piston.description).toContain('100 triangles')
  })
})

describe('mapGltfToModel: limits and bad input', () => {
  it('rejects files with no meshes', () => {
    expect(errorsOf(map({ nodes: [{ name: 'Empty' }], meshes: [] }))).toMatch(/no visible meshes/)
  })

  it('rejects too many parts and too many triangles', () => {
    const nodes = Array.from({ length: GLB_LIMITS.maxParts + 1 }, (_, i) => ({ mesh: 0, translation: [i, 0, 0] as [number, number, number] }))
    expect(errorsOf(map({ nodes, meshes: [UNIT], roots: nodes.map((_, i) => i) }))).toMatch(/separate parts/)
    expect(errorsOf(map({ nodes: [{ mesh: 0 }], meshes: [{ ...UNIT, triangles: GLB_LIMITS.maxTriangles + 1 }] }))).toMatch(/triangles/)
  })

  it('skips a zero-scale part with a warning and keeps the rest', () => {
    const r = mapOk({
      nodes: [{ name: 'Flat', mesh: 0, scale: [0, 1, 1] }, { name: 'Ok', mesh: 0, translation: [3, 0, 0] }],
      meshes: [UNIT],
      roots: [0, 1],
    })
    expect(partsOf(r.model)).toHaveLength(1)
    expect(r.warnings.join()).toMatch(/scale is zero/)
  })

  it('rejects a model with no size', () => {
    expect(errorsOf(map({ nodes: [{ mesh: 0 }], meshes: [{ min: [1, 1, 1], max: [1, 1, 1] }] }))).toMatch(/no size/)
  })
})

describe('cleanName', () => {
  it('removes control characters, collapses spaces, trims and limits the length', () => {
    expect(cleanName('  A\u0007  B ', 'x')).toBe('A B')
    expect(cleanName('', 'fallback')).toBe('fallback')
    expect(cleanName(42, 'fallback')).toBe('fallback')
    expect(cleanName('x'.repeat(100), 'f')).toHaveLength(60)
  })
})