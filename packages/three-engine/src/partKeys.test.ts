import { describe, expect, it } from 'vitest'
import { applyPartKey } from './keys'
import type { Quat, Vec3 } from './types'

const pose = (): { position: Vec3; delta: Quat } => ({ position: [0, 1, 0], delta: [0, 0, 0, 1] })

describe('applyPartKey', () => {
  it('nudges in the expected directions', () => {
    expect(applyPartKey('ArrowRight', pose())!.position![0]).toBeGreaterThan(0)
    expect(applyPartKey('ArrowUp', pose())!.position![1]).toBeGreaterThan(1)
    expect(applyPartKey('w', pose())!.position![2]).toBeLessThan(0)
  })

  it('rotates in opposite directions for opposite keys, and T resets orientation', () => {
    expect(applyPartKey('q', pose())!.delta![1]).toBeGreaterThan(0)
    expect(applyPartKey('e', pose())!.delta![1]).toBeLessThan(0)
    expect(applyPartKey('z', pose())!.delta![2]).toBeGreaterThan(0)
    const turned = applyPartKey('q', pose())!.delta!
    expect(applyPartKey('t', { position: [0, 0, 0], delta: turned })!.delta).toEqual([0, 0, 0, 1])
  })

  it('keeps parts inside the workspace', () => {
    expect(applyPartKey('ArrowRight', { position: [9, 1, 0], delta: [0, 0, 0, 1] })!.position![0]).toBe(9)
  })

  it('ignores unmapped keys', () => {
    expect(applyPartKey('x', pose())).toBeNull()
  })
})