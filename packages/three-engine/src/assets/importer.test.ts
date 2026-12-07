import type { BufferGeometry, Mesh } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getModel, indexModel, listImportedModels } from '@aether/engineering'
import { useSceneStore } from '../sceneStore'
import { buildBoxesGlb, type FixtureBox } from '../testing/glbFixture'
import { getAsset, listAssets } from './assetStore'
import { importGlbBuffer, importGlbFile, removeImportedModel } from './importer'

const BLOCK: FixtureBox = { name: 'Block', half: [1, 1, 1], material: 'Steel' }
const PISTON: FixtureBox = { name: 'Piston', half: [0.25, 0.5, 0.25], translation: [0, 2, 0] }

function must<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`import failed: ${JSON.stringify((result as { errors?: string[] }).errors)}`)
  return result as Extract<T, { ok: true }>
}

beforeEach(() => useSceneStore.getState().resetScene())
afterEach(() => {
  for (const m of listImportedModels()) removeImportedModel(m.id)
})

describe('importGlbBuffer (real GLTFLoader)', () => {
  it('imports a multi-part model: hierarchy, statistics, registry and loaded geometry', async () => {
    const buffer = buildBoxesGlb([BLOCK, PISTON], { rootName: 'Engine' })
    const r = must(await importGlbBuffer(buffer, 'engine-test.glb'))

    expect(r.stats).toEqual({ parts: 2, triangles: 24, bytes: buffer.byteLength })
    expect(r.model).toMatchObject({ name: 'engine-test', source: 'gltf', dataQuality: 'imported' })
    expect(r.model.id).toMatch(/^import:engine-test-\d+$/)
    expect(indexModel(r.model).parts.map((p) => p.name)).toEqual(['Block', 'Piston'])
    expect(r.model.components.find((c) => c.kind === 'assembly' && c.id === 'n0')?.name).toBe('Engine')
    expect(getModel(r.model.id)).toBe(r.model)

    const asset = getAsset(r.model.id)
    expect(asset?.templates.size).toBe(2)
    const mesh = asset?.templates.get(0)?.children[0] as Mesh
    expect((mesh.geometry as BufferGeometry).getAttribute('position').count).toBe(8)
    expect(mesh.position.toArray()).toEqual([0, 0, 0]) // the node's transform was not inherited
  })

  it('uses the real geometry when the bounds stored in the file are wrong', async () => {
    const lying: FixtureBox = { name: 'Liar', half: [1, 1, 1], declaredHalf: [0.5, 0.5, 0.5] }
    const honest: FixtureBox = { name: 'Honest', half: [1, 1, 1], translation: [4, 0, 0] }
    const r = must(await importGlbBuffer(buildBoxesGlb([lying, honest]), 'bounds.glb'))

    expect(r.warnings.join()).toMatch(/bounds stored in the file did not match/)
    const [a, b] = indexModel(r.model).parts
    if (a.shape.type !== 'asset' || b.shape.type !== 'asset') throw new Error('expected asset shapes')
    expect(a.shape.size[0]).toBeCloseTo(b.shape.size[0], 6) // identical boxes end up the same size
  })

  it('names the file in the description and keeps material names from the file', async () => {
    const r = must(await importGlbBuffer(buildBoxesGlb([BLOCK]), 'my part.glb'))
    expect(r.model.description).toContain('my part.glb')
    const [part] = indexModel(r.model).parts
    expect(part.material).toBe('Material in file: Steel')
    expect(part.function).toBe('Not specified in the imported file.')
  })

  it('gives every import its own id, even for the same file', async () => {
    const buffer = buildBoxesGlb([BLOCK])
    const a = must(await importGlbBuffer(buffer, 'same.glb'))
    const b = must(await importGlbBuffer(buffer, 'same.glb'))
    expect(a.model.id).not.toBe(b.model.id)
    expect(listImportedModels()).toHaveLength(2)
  })

  it('rejects bad files with readable errors and leaves nothing registered', async () => {
    const notGlb = await importGlbBuffer(new TextEncoder().encode('hello world, not a model').buffer as ArrayBuffer, 'x.glb')
    expect(notGlb.ok).toBe(false)

    const draco = await importGlbBuffer(buildBoxesGlb([BLOCK], { extra: { extensionsRequired: ['KHR_draco_mesh_compression'] } }), 'd.glb')
    expect(!draco.ok && draco.errors.join()).toMatch(/Draco/)

    expect(listImportedModels()).toEqual([])
    expect(listAssets()).toEqual([])
  })

  it('refuses a ninth model with a clear message, without leaking the loaded data', async () => {
    const buffer = buildBoxesGlb([BLOCK])
    for (let i = 0; i < 8; i++) must(await importGlbBuffer(buffer, `m${i}.glb`))
    const extra = await importGlbBuffer(buffer, 'ninth.glb')
    expect(!extra.ok && extra.errors.join()).toMatch(/At most 8/)
    expect(listAssets()).toHaveLength(8)
  })
})

describe('importGlbFile', () => {
  const fileOf = (name: string, buffer: ArrayBuffer, size = buffer.byteLength) => ({ name, size, arrayBuffer: async () => buffer })

  it('only accepts .glb files and enforces the size limit before reading', async () => {
    const buffer = buildBoxesGlb([BLOCK])
    const wrong = await importGlbFile(fileOf('model.gltf', buffer))
    expect(!wrong.ok && wrong.errors.join()).toMatch(/\.glb/)

    const read = vi.fn(async () => buffer)
    const huge = await importGlbFile({ name: 'big.glb', size: 41 * 1024 * 1024, arrayBuffer: read })
    expect(!huge.ok && huge.errors.join()).toMatch(/limit is 40 MB/)
    expect(read).not.toHaveBeenCalled()
  })

  it('accepts an upper-case extension and reports unreadable files', async () => {
    must(await importGlbFile(fileOf('PART.GLB', buildBoxesGlb([BLOCK]))))
    const broken = await importGlbFile({
      name: 'x.glb',
      size: 10,
      arrayBuffer: async () => {
        throw new Error('disk error')
      },
    })
    expect(!broken.ok && broken.errors.join()).toMatch(/could not be read/)
  })
})

describe('removeImportedModel', () => {
  it('removes its scene objects, unregisters the model and frees its GPU data', async () => {
    const r = must(await importGlbBuffer(buildBoxesGlb([BLOCK, PISTON]), 'remove.glb'))
    const geometry = (getAsset(r.model.id)?.templates.get(0)?.children[0] as Mesh).geometry as BufferGeometry
    const freed = vi.fn()
    geometry.addEventListener('dispose', freed)

    const first = useSceneStore.getState().addModel(r.model.id)
    useSceneStore.getState().addModel(r.model.id)
    expect(first).toBeTruthy()

    expect(removeImportedModel(r.model.id)).toBe(2)
    expect(Object.values(useSceneStore.getState().objects).some((o) => o.modelId === r.model.id)).toBe(false)
    expect(getModel(r.model.id)).toBeUndefined()
    expect(freed).toHaveBeenCalledTimes(1)
    expect(getAsset(r.model.id)).toBeUndefined()
  })

  it('does nothing for built-in or unknown models', () => {
    expect(removeImportedModel('induction-motor')).toBe(0)
    expect(removeImportedModel('import:nope')).toBe(0)
    expect(getModel('induction-motor')).toBeDefined()
  })
})