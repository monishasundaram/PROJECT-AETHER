import { afterEach, describe, expect, it, vi } from 'vitest'
import { mapGltfToModel } from './gltf/mapModel'
import { normalizeGltf } from './gltf/normalize'
import { simpleGltf } from './gltf/testUtils'
import {
  MAX_IMPORTED_MODELS,
  MODELS,
  getModel,
  getModelsVersion,
  listImportedModels,
  listModels,
  registerModel,
  subscribeModels,
  unregisterModel,
} from './models'
import type { ModelDef } from './schema'

function imported(id: string): ModelDef {
  const n = normalizeGltf(
    simpleGltf({ nodes: [{ name: 'A', mesh: 0 }], meshes: [{ min: [-1, -1, -1], max: [1, 1, 1] }] }),
    null,
  )
  if (!n.ok) throw new Error(n.errors.join())
  const r = mapGltfToModel(n.gltf, { modelId: id, assetId: id, name: 'Test', fileName: 'test.glb' })
  if (!r.ok) throw new Error(r.errors.join())
  return r.model
}

afterEach(() => {
  for (const m of listImportedModels()) unregisterModel(m.id)
})

describe('model registry', () => {
  it('finds built-in models and registered imports alike', () => {
    expect(getModel('induction-motor')?.name).toBe('Induction motor')
    expect(getModel('import:a')).toBeUndefined()
    registerModel(imported('import:a'))
    expect(getModel('import:a')?.category).toBe('Imported')
    expect(listModels().map((m) => m.id)).toEqual([...MODELS.map((m) => m.id), 'import:a'])
    expect(unregisterModel('import:a')).toBe(true)
    expect(getModel('import:a')).toBeUndefined()
    expect(unregisterModel('import:a')).toBe(false)
  })

  it('notifies subscribers and bumps the version only when something changes', () => {
    const listener = vi.fn()
    const off = subscribeModels(listener)
    const before = getModelsVersion()
    registerModel(imported('import:a'))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getModelsVersion()).toBe(before + 1)
    unregisterModel('import:nope')
    expect(listener).toHaveBeenCalledTimes(1)
    off()
    unregisterModel('import:a')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('refuses duplicates, built-in ids, models that are not imports, and invalid models', () => {
    registerModel(imported('import:a'))
    expect(() => registerModel(imported('import:a'))).toThrow(/already exists/)
    expect(() => registerModel(imported('induction-motor'))).toThrow(/already exists/)
    expect(() => registerModel(MODELS[0])).toThrow(/Only imported models/)
    expect(() => registerModel({ ...imported('import:b'), components: [] })).toThrow(/invalid/)
    expect(getModel('import:b')).toBeUndefined()
  })

  it('limits how many imports can be loaded at once', () => {
    for (let i = 0; i < MAX_IMPORTED_MODELS; i++) registerModel(imported(`import:m${i}`))
    expect(() => registerModel(imported('import:extra'))).toThrow(/At most/)
  })
})