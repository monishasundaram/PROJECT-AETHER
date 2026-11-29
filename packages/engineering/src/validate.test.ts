import { describe, expect, it } from 'vitest'
import { mini } from './explode.test'
import type { ModelDef } from './schema'
import { validateModel } from './validate'

const errorsFor = (mutate: (m: ModelDef) => void) => {
  const m = mini()
  mutate(m)
  return validateModel(m)
}

describe('validateModel', () => {
  it('accepts a valid model', () => {
    expect(validateModel(mini())).toEqual([])
  })

  it('rejects duplicate ids', () => {
    expect(errorsFor((m) => void (m.components[2].id = 'left')).join()).toMatch(/Duplicate component id/)
  })

  it('rejects an unknown parent', () => {
    expect(errorsFor((m) => void (m.components[1].parentId = 'ghost')).join()).toMatch(/unknown parent/)
  })

  it('rejects a part used as a parent', () => {
    expect(errorsFor((m) => void (m.components[2].parentId = 'left')).join()).toMatch(/part as its parent/)
  })

  it('rejects zero or several roots', () => {
    expect(errorsFor((m) => void (m.components[1].parentId = null)).join()).toMatch(/exactly one root/)
  })

  it('rejects bad geometry', () => {
    expect(
      errorsFor((m) => {
        const p = m.components[1]
        if (p.kind === 'part') p.shape = { type: 'tube', outerRadius: 1, innerRadius: 2, height: 1 }
      }).join(),
    ).toMatch(/tube needs/)
  })

  it('rejects links to unknown parts, to themselves, and duplicates', () => {
    expect(errorsFor((m) => m.links.push({ a: 'left', b: 'ghost', kind: 'bolted' })).join()).toMatch(/unknown part "ghost"/)
    expect(errorsFor((m) => m.links.push({ a: 'left', b: 'left', kind: 'bolted' })).join()).toMatch(/itself/)
    expect(errorsFor((m) => m.links.push({ a: 'mid', b: 'left', kind: 'seated' })).join()).toMatch(/Duplicate link/)
  })

  it('rejects an empty assembly', () => {
    expect(
      errorsFor((m) => m.components.push({ kind: 'assembly', id: 'empty', name: 'E', parentId: 'root', function: 'f', description: 'd' })).join(),
    ).toMatch(/has no children/)
  })
})