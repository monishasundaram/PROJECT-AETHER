import { describe, expect, it } from 'vitest'
import { asm, part } from './builders'
import { quatFromAxisAngle } from './quat'
import { boundingRadius, maxDimension } from './assembly/spec'
import { orientationError } from './assembly/rules'
import type { ModelDef, PartDef, PartShape } from './schema'
import { validateModel } from './validate'

const asset = (over: Partial<Extract<PartShape, { type: 'asset' }>> = {}): PartShape => ({
  type: 'asset',
  assetId: 'a',
  meshIndex: 0,
  center: [0, 0, 0],
  scale: [1, 1, 1],
  size: [2, 4, 4],
  ...over,
})

const modelWith = (shape: PartShape): ModelDef => ({
  id: 'import:x',
  name: 'X',
  category: 'Imported',
  description: 'd',
  source: 'gltf',
  dataQuality: 'imported',
  restY: 1,
  components: [
    asm('root', 'X', null, 'f', 'd'),
    part({ id: 'p', name: 'P', parent: 'root', shape, at: [0, 0, 0], color: '#fff', push: [[0, 1, 0], 1], fn: 'f', about: 'd' }),
  ],
  links: [],
})

describe('asset shapes', () => {
  it('validate when well formed', () => {
    expect(validateModel(modelWith(asset()))).toEqual([])
    expect(validateModel(modelWith(asset({ scale: [-1, 1, 1] })))).toEqual([]) // mirrored is fine
    expect(validateModel(modelWith(asset({ size: [0, 1, 1] })))).toEqual([]) // flat is fine
  })

  it.each([
    ['an empty asset id', asset({ assetId: '' })],
    ['a negative mesh index', asset({ meshIndex: -1 })],
    ['a fractional mesh index', asset({ meshIndex: 1.5 })],
    ['a zero scale', asset({ scale: [0, 1, 1] })],
    ['a non-finite centre', asset({ center: [NaN, 0, 0] })],
    ['a negative size', asset({ size: [-1, 1, 1] })],
  ])('are rejected with %s', (_label, shape) => {
    expect(validateModel(modelWith(shape)).join()).toMatch(/asset parts need/)
  })

  it('have a bounding radius and largest dimension from their size', () => {
    const s = asset()
    expect(boundingRadius(s)).toBeCloseTo(0.5 * Math.hypot(2, 4, 4), 9)
    expect(maxDimension(s)).toBe(4)
  })

  it('care about full orientation, like boxes', () => {
    const p = modelWith(asset()).components[1] as PartDef
    expect(orientationError(p, quatFromAxisAngle([0, 1, 0], 1))).toBeCloseTo(1, 6)
  })
})