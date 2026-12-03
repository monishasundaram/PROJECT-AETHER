import { describe, expect, it } from 'vitest'
import { connectionsOf, indexModel, leafIdsWithin } from './hierarchy'
import { MODELS } from './models'
import {
  describeFromMetadata,
  metadataProvider,
  withFallback,
  type Explanation,
  type ExplanationProvider,
} from './explain'

describe.each(MODELS)('explanations for $id', (model) => {
  const index = indexModel(model)

  it('are built from each component’s own data', () => {
    for (const c of model.components) {
      const e = describeFromMetadata({ model, componentId: c.id })
      expect(e.source, c.id).toBe('metadata')
      expect(e.text, c.id).toContain(c.function.trim())
      for (const link of connectionsOf(model, c.id)) {
        expect(e.text, `${c.id} → ${link.other}`).toContain(index.byId.get(link.other)!.name)
      }
      for (const fact of e.facts) expect(e.text, `${c.id}: ${fact}`).toContain(fact)
      if (model.dataQuality === 'sample') expect(e.text).toContain('illustrative sample data')
    }
  })

  it('say how many parts an assembly contains', () => {
    for (const c of model.components.filter((x) => x.kind === 'assembly')) {
      const n = leafIdsWithin(index, c.id).length
      expect(describeFromMetadata({ model, componentId: c.id }).text).toContain(`It contains ${n} part`)
    }
  })
})

describe('describeFromMetadata', () => {
  it('rejects an unknown component', () => {
    expect(() => describeFromMetadata({ model: MODELS[0], componentId: 'nope' })).toThrow(/Unknown component/)
  })

  it('names the parent assembly and the material', () => {
    const engine = MODELS.find((m) => m.id === 'single-cylinder-engine')!
    const text = describeFromMetadata({ model: engine, componentId: 'piston' }).text
    expect(text).toContain('Piston is a part of the Top end.')
    expect(text).toContain('Material: Aluminium alloy (typical).')
  })
})

describe('withFallback', () => {
  const ctx = () => ({ model: MODELS[0], componentId: MODELS[0].components[0].id })
  const ai: Explanation = { text: 'AI text', source: 'ai', facts: [] }
  const provider = (explain: ExplanationProvider['explain']): ExplanationProvider => ({ id: 'test', explain })

  it('uses the primary provider when it works', async () => {
    expect(await withFallback(provider(async () => ai), metadataProvider).explain(ctx())).toEqual(ai)
  })

  it('falls back when the primary throws, rejects or hangs', async () => {
    const throws = provider(() => {
      throw new Error('x')
    })
    const rejects = provider(() => Promise.reject(new Error('x')))
    const hangs = provider(() => new Promise<Explanation>(() => {}))
    for (const bad of [throws, rejects, hangs]) {
      const result = await withFallback(bad, metadataProvider, 20).explain(ctx())
      expect(result.source).toBe('metadata')
    }
  })

  it('has a combined id', () => {
    expect(withFallback(provider(async () => ai), metadataProvider).id).toBe('test+metadata')
  })
})