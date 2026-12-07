import { describe, expect, it } from 'vitest'
import type { AssetShape } from '@aether/engineering'
import { assetPlacement } from './placement'

const shape = (over: Partial<AssetShape> = {}): AssetShape => ({
  type: 'asset',
  assetId: 'a',
  meshIndex: 0,
  center: [1, 2, 3],
  scale: [2, 0.5, -1],
  size: [1, 1, 1],
  ...over,
})

describe('assetPlacement', () => {
  it('scales the mesh and shifts it so its bounding-box centre sits at the part origin', () => {
    expect(assetPlacement(shape())).toEqual({ scale: [2, 0.5, -1], position: [-2, -1, 3] })
  })

  it('never produces negative zero', () => {
    const p = assetPlacement(shape({ center: [0, 0, 0] }))
    expect(p.position.every((v) => Object.is(v, 0))).toBe(true)
  })
})