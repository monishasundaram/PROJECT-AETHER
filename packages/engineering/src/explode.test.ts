import { describe, expect, it } from 'vitest'
import { asm, part } from './builders'
import { computeExplodeLayout, DEFAULT_EXPLODE, modelCenter, partPosition } from './explode'
import type { ModelDef } from './schema'

export const mini = (): ModelDef => ({
  id: 'mini',
  name: 'Mini',
  category: 'Test',
  description: '',
  source: 'procedural',
  dataQuality: 'sample',
  restY: 0,
  components: [
    asm('root', 'Root', null, 'f', 'd'),
    part({ id: 'left', name: 'Left', parent: 'root', shape: { type: 'box', size: [1, 1, 1] }, at: [-2, 0, 0], color: '#fff', push: [[0, 1, 0], 1], fn: 'f', about: 'd' }),
    part({ id: 'right', name: 'Right', parent: 'root', shape: { type: 'box', size: [1, 1, 1] }, at: [2, 0, 0], color: '#fff', push: [[0, 2, 0], 2], fn: 'f', about: 'd' }),
    part({ id: 'mid', name: 'Mid', parent: 'root', shape: { type: 'box', size: [1, 1, 1] }, at: [0, 0, 0], color: '#fff', push: [[0, 1, 0], 0], fn: 'f', about: 'd' }),
  ],
  links: [{ a: 'left', b: 'mid', kind: 'bolted' }],
})

describe('explode layout', () => {
  it('authored mode normalises the direction and applies distance × spread', () => {
    const layout = computeExplodeLayout(mini(), { ...DEFAULT_EXPLODE, spread: 1.5 })
    expect(layout.right[0]).toBeCloseTo(0, 9)
    expect(layout.right[1]).toBeCloseTo(3, 9) // distance 2 × spread 1.5, direction normalised
    expect(layout.mid).toEqual([0, 0, 0])
  })

  it('radial mode pushes parts away from the model center', () => {
    const layout = computeExplodeLayout(mini(), { mode: 'radial', axis: 'y', spread: 1 })
    expect(layout.left[0]).toBeLessThan(0)
    expect(layout.right[0]).toBeGreaterThan(0)
    expect(layout.mid).toEqual([0, 0, 0]) // distance 0 stays put
  })

  it('axial mode sends parts either side of the center in opposite directions', () => {
    const layout = computeExplodeLayout(mini(), { mode: 'axial', axis: 'x', spread: 1 })
    expect(layout.left).toEqual([-1, 0, 0])
    expect(layout.right).toEqual([2, 0, 0])
  })

  it('factor 1 reaches the offset and factor 0 is exactly the assembled position', () => {
    const model = mini()
    const layout = computeExplodeLayout(model, DEFAULT_EXPLODE)
    const left = model.components[1]
    if (left.kind !== 'part') throw new Error('fixture')
    expect(partPosition(left, layout.left, 1)).toEqual([-2, 1, 0])
    expect(partPosition(left, layout.left, 0)).toEqual(left.position)
  })

  it('computes the center from part positions', () => {
    const parts = mini().components.filter((c) => c.kind === 'part')
    expect(modelCenter(parts as never)).toEqual([0, 0, 0])
  })
})