import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { asm, part, registerModel, unregisterModel, type ModelDef } from '@aether/engineering'
import { useSceneStore } from './sceneStore'
import { captureSnapshot, countUnsavable } from './snapshot'

const get = () => useSceneStore.getState()
const sceneOf = () => ({ order: get().order, objects: get().objects, views: get().views })

const IMPORTED: ModelDef = {
  id: 'import:snap',
  name: 'Imported thing',
  category: 'Imported',
  description: 'd',
  source: 'gltf',
  dataQuality: 'imported',
  restY: 1,
  components: [
    asm('root', 'Imported thing', null, 'f', 'd'),
    part({
      id: 'p',
      name: 'P',
      parent: 'root',
      shape: { type: 'asset', assetId: 'a', meshIndex: 0, center: [0, 0, 0], scale: [1, 1, 1], size: [1, 1, 1] },
      at: [0, 0, 0],
      color: '#fff',
      push: [[0, 1, 0], 1],
      fn: 'f',
      about: 'd',
    }),
  ],
  links: [],
}

beforeEach(() => {
  registerModel(IMPORTED)
  get().resetScene()
})
afterEach(() => unregisterModel(IMPORTED.id))

describe('imported models and saved scenes', () => {
  it('can be added to the scene like any other model', () => {
    const id = get().addModel(IMPORTED.id)
    expect(id).toBe('import:snap#2')
    expect(get().objects[id!].modelId).toBe(IMPORTED.id)
  })

  it('are left out of a snapshot, and counted as unsavable', () => {
    get().addModel(IMPORTED.id)
    expect(countUnsavable(sceneOf())).toBe(1)
    expect(captureSnapshot(sceneOf()).objects.map((o) => o.modelId)).toEqual(['single-cylinder-engine'])
  })

  it('do not count when the scene only has built-in models', () => {
    expect(countUnsavable(sceneOf())).toBe(0)
  })
})