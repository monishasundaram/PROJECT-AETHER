import { describe, expect, it } from 'vitest'
import { computeExplodeLayout, DEFAULT_EXPLODE, partPosition } from './explode'
import { indexModel } from './hierarchy'
import { getModel, MODELS } from './models'
import { validateModel } from './validate'

describe.each(MODELS)('model $id', (model) => {
  it('passes validation', () => {
    expect(validateModel(model)).toEqual([])
  })

  it('has many independently selectable parts and several assemblies', () => {
    const index = indexModel(model)
    expect(index.parts.length).toBeGreaterThanOrEqual(12)
    expect(model.components.length - index.parts.length).toBeGreaterThanOrEqual(3)
  })

  it('is labelled as sample data, and every part states its function and a typical material', () => {
    expect(model.dataQuality).toBe('sample')
    for (const p of indexModel(model).parts) {
      expect(p.function.length, p.id).toBeGreaterThan(10)
      expect(p.material, p.id).toMatch(/\(typical\)/)
    }
  })

  it('restores the assembly exactly at factor 0 in every mode', () => {
    const index = indexModel(model)
    for (const mode of ['authored', 'radial', 'axial'] as const) {
      const layout = computeExplodeLayout(model, { ...DEFAULT_EXPLODE, mode })
      for (const p of index.parts) expect(partPosition(p, layout[p.id], 0), `${mode}:${p.id}`).toEqual(p.position)
    }
  })

  it('moves non-anchor parts when exploded', () => {
    const layout = computeExplodeLayout(model, DEFAULT_EXPLODE)
    const moved = indexModel(model).parts.filter((p) => Math.hypot(...layout[p.id]) > 0.1)
    expect(moved.length).toBeGreaterThanOrEqual(indexModel(model).parts.length - 2)
  })
})

describe('registry', () => {
  it('has the three required models with unique ids', () => {
    expect(MODELS.map((m) => m.id)).toEqual(['single-cylinder-engine', 'desktop-motherboard', 'induction-motor'])
    expect(getModel('induction-motor')?.name).toBe('Induction motor')
    expect(getModel('nope')).toBeUndefined()
  })
})