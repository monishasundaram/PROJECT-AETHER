import { describe, expect, it } from 'vitest'
import { nextFreePosition } from './placement'

describe('nextFreePosition', () => {
  it('uses the center slot first, at the model rest height', () => {
    expect(nextFreePosition([], 0.8)).toEqual([0, 0.8, 0])
  })

  it('skips occupied slots, including near misses', () => {
    expect(nextFreePosition([[0.5, 1, 0.3]], 0.8)).toEqual([-6, 0.8, 0])
    expect(nextFreePosition([[0, 1, 0], [-6, 1, 0]], 0.8)).toEqual([6, 0.8, 0])
  })

  it('falls back to the center when every slot is busy', () => {
    const all: [number, number, number][] = [[0, 0, 0], [-6, 0, 0], [6, 0, 0], [0, 0, -6], [-6, 0, -6], [6, 0, -6]]
    expect(nextFreePosition(all, 0.8)).toEqual([0, 0.8, 0])
  })
})