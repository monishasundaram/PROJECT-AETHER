import { describe, expect, it } from 'vitest'
import { describeFromMetadata } from './explain'
import { mapGltfToModel } from './gltf/mapModel'
import { normalizeGltf } from './gltf/normalize'
import { simpleGltf } from './gltf/testUtils'

describe('explanations for imported models', () => {
  const n = normalizeGltf(
    simpleGltf({
      nodes: [{ name: 'Housing', children: [1] }, { name: 'Shaft', mesh: 0 }],
      meshes: [{ min: [-1, -1, -1], max: [1, 1, 1], material: 'Steel' }],
    }),
    null,
  )
  if (!n.ok) throw new Error(n.errors.join())
  const mapped = mapGltfToModel(n.gltf, { modelId: 'import:e', assetId: 'e', name: 'Thing', fileName: 'thing.glb' })
  if (!mapped.ok) throw new Error(mapped.errors.join())
  const model = mapped.model

  it('say plainly that the data comes from a file and is not specified', () => {
    const e = describeFromMetadata({ model, componentId: 'n1' })
    expect(e.source).toBe('metadata')
    expect(e.text).toContain('Shaft is a part of the Housing.')
    expect(e.text).toContain('Not specified in the imported file.')
    expect(e.text).toContain('Material: Material in file: Steel.')
    expect(e.text).toContain('imported from a file')
    expect(e.text).not.toContain('illustrative sample data')
  })

  it('work for assemblies too', () => {
    expect(describeFromMetadata({ model, componentId: 'n0' }).text).toContain('It contains 1 part.')
  })
})