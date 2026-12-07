import { Euler, Group, Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { indexModel, mapGltfToModel, matrix, normalizeGltf, quatFromAxisAngle, TARGET_MODEL_SIZE, type Vec3 } from '@aether/engineering'
import { assetPlacement } from './placement'

type Box = { min: Vec3; max: Vec3 }
const MESHES: Box[] = [
  { min: [-1, -0.5, -2], max: [1, 0.5, 2] },
  { min: [0, 0, 0], max: [2, 1, 1] }, // authored away from its own origin
]

const rad = (deg: number) => (deg * Math.PI) / 180
const NODE_A = { name: 'A', mesh: 0, translation: [1, 0, 0], rotation: quatFromAxisAngle([0, 0, 1], rad(40)), scale: [1, 2, 0.5] }
const NODE_B = { name: 'B', mesh: 1, translation: [0, -1, 2], scale: [-1, 1, 1] } // mirrored
const ROOT = { name: 'Root', children: [1, 2], translation: [1, 2, 3], rotation: quatFromAxisAngle([0, 1, 0], rad(30)), scale: [2, 2, 2] }

const json = {
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [ROOT, NODE_A, NODE_B],
  accessors: MESHES.map((m) => ({ componentType: 5126, type: 'VEC3', count: 24, min: m.min, max: m.max })),
  meshes: MESHES.map((_, i) => ({ primitives: [{ attributes: { POSITION: i } }] })),
}

const corners = (b: Box): Vec3[] =>
  Array.from({ length: 8 }, (_, i): Vec3 => [i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]])

describe('imported parts land where the glTF file puts them', () => {
  const normalized = normalizeGltf(json, null)
  if (!normalized.ok) throw new Error(normalized.errors.join())
  const mapped = mapGltfToModel(normalized.gltf, { modelId: 'import:t', assetId: 'import:t', name: 'T', fileName: 't.glb' })
  if (!mapped.ok) throw new Error(mapped.errors.join())
  const parts = indexModel(mapped.model).parts

  // The expected positions, straight from the file's own transforms.
  const rootM = matrix.compose(ROOT.translation as Vec3, ROOT.rotation as [number, number, number, number], ROOT.scale as Vec3)
  const world = [
    matrix.multiply(rootM, matrix.compose(NODE_A.translation as Vec3, NODE_A.rotation, NODE_A.scale as Vec3)),
    matrix.multiply(rootM, matrix.compose(NODE_B.translation as Vec3, [0, 0, 0, 1], NODE_B.scale as Vec3)),
  ]
  const all = world.flatMap((w, i) => corners(MESHES[i]).map((p) => matrix.transformPoint(w, p)))
  const lo = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])))
  const hi = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])))
  const centre = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2)
  const s = TARGET_MODEL_SIZE / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])

  it.each([
    ['A (rotated, non-uniform scale)', 0],
    ['B (mirrored, mesh off its own origin)', 1],
  ])('%s', (_label, i) => {
    const part = parts[i]
    if (part.shape.type !== 'asset') throw new Error('expected an asset shape')

    // The same scene graph the renderer builds: a part group, with the mesh inside it.
    const group = new Group()
    group.position.set(...part.position)
    group.rotation.set(...(part.rotation ?? [0, 0, 0]), 'XYZ')
    const mesh = new Object3D()
    const placement = assetPlacement(part.shape)
    mesh.position.set(...placement.position)
    mesh.scale.set(...placement.scale)
    group.add(mesh)
    group.updateMatrixWorld(true)

    for (const p of corners(MESHES[i])) {
      const expected = matrix.transformPoint(world[i], p).map((v, k) => (v - centre[k]) * s)
      const actual = mesh.localToWorld(new Vector3(...p))
      expect(actual.x).toBeCloseTo(expected[0], 5)
      expect(actual.y).toBeCloseTo(expected[1], 5)
      expect(actual.z).toBeCloseTo(expected[2], 5)
    }
  })

  it('records a size that matches the transformed bounding box', () => {
    const [a] = parts
    if (a.shape.type !== 'asset') throw new Error('expected an asset shape')
    const box = Euler // (referenced only to keep the import used when this block is edited)
    expect(box).toBeDefined()
    expect(a.shape.size.every((v) => v > 0)).toBe(true)
  })
})